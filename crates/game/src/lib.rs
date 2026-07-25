use serde::{Deserialize, Serialize};

const DIRECTIONS: [(i8, i8); 6] = [(1, 0), (1, -1), (0, -1), (-1, 0), (-1, 1), (0, 1)];

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Tile {
    pub id: u8,
    pub q: i8,
    pub r: i8,
    pub direction: u8,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Cell {
    pub q: i8,
    pub r: i8,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Puzzle {
    pub level: u8,
    pub title: String,
    pub radius: u8,
    pub move_limit: u16,
    pub cells: Vec<Cell>,
    pub tiles: Vec<Tile>,
}

pub fn generate_puzzle(level: u8) -> Puzzle {
    let level = level.clamp(1, 20);
    let mut generator = Generator::new(level);
    let (mut tiles, solution) = generator.generate();
    tiles.sort_by_key(|tile| tile.id);

    debug_assert!(solves(&tiles, &solution, &generator.cells));

    Puzzle {
        level,
        title: level_title(level).to_owned(),
        radius: generator.radius as u8,
        move_limit: solution.len() as u16 + generator.radius as u16 + 1,
        cells: generator.cells,
        tiles,
    }
}

fn level_radius(level: u8) -> i8 {
    match level {
        1..=6 => 2,
        7..=14 => 3,
        _ => 4,
    }
}

fn level_key_count(level: u8) -> u8 {
    match level {
        1..=3 => 4,
        4 => 5,
        5..=6 => 6,
        7..=9 => 7,
        10..=12 => 8,
        13..=14 => 9,
        15..=17 => 11,
        _ => 12,
    }
}

fn minimum_tile_count(cell_count: usize) -> u8 {
    ((cell_count * 4) / 5 + 1)
        .try_into()
        .expect("board should fit within the tile id range")
}

fn has_too_many_empty_cells(cell_count: usize, tile_count: usize) -> bool {
    (cell_count - tile_count) * 5 >= cell_count
}

fn level_bluff_count(level: u8, cell_count: usize) -> u8 {
    minimum_tile_count(cell_count) - level_key_count(level)
}

fn level_title(level: u8) -> &'static str {
    const TITLES: [&str; 5] = [
        "FIRST LIGHT",
        "SIDE WIND",
        "TIDAL TURN",
        "CROSS CURRENT",
        "LAST GLOW",
    ];
    TITLES[(level as usize - 1) % TITLES.len()]
}

fn level_cells(level: u8, radius: i8) -> Vec<Cell> {
    let mut cells = Vec::new();

    for q in -radius..=radius {
        for r in -radius..=radius {
            let in_hex = q.abs() <= radius && r.abs() <= radius && (q + r).abs() <= radius;
            let keep = match (level - 1) % 5 {
                0 => in_hex && (q, r) != (radius, 0) && (q, r) != (-radius, 0),
                1 => (q, r) != (0, 0) && (q, r) != (radius, radius) && (q, r) != (-radius, -radius),
                2 => {
                    (in_hex || (q + r == radius + 1 && q > 0))
                        && (q, r) != (0, 0)
                        && (q, r) != (-radius, radius)
                }
                3 => (q.abs() <= 1 || r.abs() <= 1 || (q + r).abs() <= 1) && (q, r) != (0, 0),
                _ => {
                    (q, r) != (radius, radius)
                        && (q, r) != (-radius, -radius)
                        && (q, r) != (radius, -radius)
                        && (q, r) != (-radius, radius)
                        && (q, r) != (0, 0)
                        && (radius < 3 || (q, r) != (1, -1))
                }
            };

            if keep {
                cells.push(Cell { q, r });
            }
        }
    }

    cells
}

struct Generator {
    rng: XorShift64,
    radius: i8,
    cells: Vec<Cell>,
    key_count: u8,
    bluff_count: u8,
}

struct BluffRoute {
    tile: Tile,
    cells: Vec<(i8, i8)>,
    blocked_routes: usize,
}

fn coordinate_distance(left: (i8, i8), right: (i8, i8)) -> i8 {
    let dq = left.0 - right.0;
    let dr = left.1 - right.1;
    dq.abs().max(dr.abs()).max((dq + dr).abs())
}

fn hex_distance(left: &Tile, right: &Tile) -> i8 {
    coordinate_distance((left.q, left.r), (right.q, right.r))
}

fn same_direction_cluster_size(tiles: &[Tile], candidate: &Tile) -> usize {
    let same_direction: Vec<&Tile> = tiles
        .iter()
        .filter(|tile| tile.direction == candidate.direction)
        .collect();
    let mut connected = vec![false; same_direction.len()];
    let mut frontier = vec![(candidate.q, candidate.r)];

    while let Some(current) = frontier.pop() {
        for (index, tile) in same_direction.iter().enumerate() {
            if !connected[index] && coordinate_distance(current, (tile.q, tile.r)) == 1 {
                connected[index] = true;
                frontier.push((tile.q, tile.r));
            }
        }
    }

    connected.into_iter().filter(|value| *value).count() + 1
}

fn direction_spread_score(tiles: &[Tile], candidate: &Tile) -> (usize, usize, usize, usize) {
    let same_direction: Vec<&Tile> = tiles
        .iter()
        .filter(|tile| tile.direction == candidate.direction)
        .collect();
    let adjacent = same_direction
        .iter()
        .filter(|tile| hex_distance(tile, candidate) == 1)
        .count();
    let nearby = same_direction
        .iter()
        .filter(|tile| hex_distance(tile, candidate) == 2)
        .count();

    (
        same_direction_cluster_size(tiles, candidate),
        adjacent,
        nearby,
        same_direction.len(),
    )
}

impl Generator {
    fn new(level: u8) -> Self {
        let radius = level_radius(level);
        let cells = level_cells(level, radius);
        let key_count = level_key_count(level);
        Self {
            rng: XorShift64::new(0x7A11_DA7A_C0DE_0000 ^ u64::from(level)),
            radius,
            bluff_count: level_bluff_count(level, cells.len()),
            cells,
            key_count,
        }
    }

    fn generate(&mut self) -> (Vec<Tile>, Vec<u8>) {
        let tile_count = self.key_count + self.bluff_count;
        let mut tiles = Vec::with_capacity(tile_count as usize);
        let mut solution = Vec::new();

        for id in 0..self.key_count {
            let Some(tile) = self.open_key_route(&tiles, id) else {
                break;
            };

            tiles.push(tile);
            solution.push(id);
        }

        for id in self.key_count..tile_count {
            let Some((tile, _)) = self.open_bluff_route(&tiles, id) else {
                break;
            };

            tiles.push(tile);
            solution.push(id);
        }

        self.trim_empty_cells(&tiles);
        solution.reverse();
        (tiles, solution)
    }

    fn trim_empty_cells(&mut self, tiles: &[Tile]) {
        while has_too_many_empty_cells(self.cells.len(), tiles.len()) {
            let Some(index) = self
                .cells
                .iter()
                .enumerate()
                .filter(|(_, cell)| !occupied(tiles, cell.q, cell.r))
                .max_by_key(|(_, cell)| {
                    (
                        cell.q.abs().max(cell.r.abs()).max((cell.q + cell.r).abs()),
                        cell.q,
                        cell.r,
                    )
                })
                .map(|(index, _)| index)
            else {
                break;
            };
            self.cells.remove(index);
        }
    }

    fn open_key_route(&mut self, tiles: &[Tile], id: u8) -> Option<Tile> {
        let open_paths: Vec<Vec<(i8, i8)>> = tiles
            .iter()
            .filter_map(|tile| route_cells(tiles, tile, &self.cells))
            .collect();
        let routes: Vec<(Tile, usize)> = self
            .route_candidates(tiles, id, 2)
            .into_iter()
            .map(|(tile, _)| {
                let blocked_routes = open_paths
                    .iter()
                    .filter(|path| path.contains(&(tile.q, tile.r)))
                    .count();
                (tile, blocked_routes)
            })
            .collect();

        let most_blocked = routes.iter().map(|(_, count)| *count).max()?;
        let mut best_routes: Vec<Tile> = routes
            .into_iter()
            .filter_map(|(tile, count)| (count == most_blocked).then_some(tile))
            .collect();
        let best_spread = best_routes
            .iter()
            .map(|tile| direction_spread_score(tiles, tile))
            .min()?;
        best_routes.retain(|tile| direction_spread_score(tiles, tile) == best_spread);

        let index = self.rng.index(best_routes.len());
        Some(best_routes.swap_remove(index))
    }

    fn open_bluff_route(&mut self, tiles: &[Tile], id: u8) -> Option<(Tile, Vec<(i8, i8)>)> {
        let open_paths: Vec<Vec<(i8, i8)>> = tiles
            .iter()
            .filter_map(|tile| route_cells(tiles, tile, &self.cells))
            .collect();
        let routes: Vec<BluffRoute> = self
            .route_candidates(tiles, id, 1)
            .into_iter()
            .map(|(tile, route)| {
                let blocked_routes = open_paths
                    .iter()
                    .filter(|path| path.contains(&(tile.q, tile.r)))
                    .count();
                BluffRoute {
                    tile,
                    cells: route,
                    blocked_routes,
                }
            })
            .collect();

        let fewest_blocked = routes.iter().map(|route| route.blocked_routes).min()?;
        let longest_route = routes
            .iter()
            .filter(|route| route.blocked_routes == fewest_blocked)
            .map(|route| route.cells.len())
            .max()?;
        let mut best_routes: Vec<(Tile, Vec<(i8, i8)>)> = routes
            .into_iter()
            .filter_map(|route| {
                (route.blocked_routes == fewest_blocked
                    && route.cells.len().saturating_add(1) >= longest_route)
                    .then_some((route.tile, route.cells))
            })
            .collect();
        let best_spread = best_routes
            .iter()
            .map(|(tile, _)| direction_spread_score(tiles, tile))
            .min()?;
        best_routes.retain(|(tile, _)| direction_spread_score(tiles, tile) == best_spread);

        let index = self.rng.index(best_routes.len());
        Some(best_routes.swap_remove(index))
    }

    fn route_candidates(
        &self,
        tiles: &[Tile],
        id: u8,
        minimum_steps: usize,
    ) -> Vec<(Tile, Vec<(i8, i8)>)> {
        let mut routes = Vec::new();

        for cell in &self.cells {
            if occupied(tiles, cell.q, cell.r) {
                continue;
            }
            for direction in 0..DIRECTIONS.len() {
                let tile = Tile {
                    id,
                    q: cell.q,
                    r: cell.r,
                    direction: direction as u8,
                };
                if let Some(route) = route_cells(tiles, &tile, &self.cells)
                    && route.len() + 1 >= minimum_steps
                {
                    routes.push((tile, route));
                }
            }
        }

        routes
    }
}

fn apply_move(tiles: &mut Vec<Tile>, id: u8, cells: &[Cell]) -> bool {
    let Some(index) = tiles.iter().position(|tile| tile.id == id) else {
        return false;
    };
    if route_steps(tiles, &tiles[index], cells).is_none() {
        return false;
    }

    tiles.remove(index);
    true
}

fn route_steps(tiles: &[Tile], tile: &Tile, cells: &[Cell]) -> Option<usize> {
    route_cells(tiles, tile, cells).map(|route| route.len() + 1)
}

fn route_cells(tiles: &[Tile], tile: &Tile, cells: &[Cell]) -> Option<Vec<(i8, i8)>> {
    let mut moving = tile.clone();
    let mut path = Vec::new();

    loop {
        let (dq, dr) = DIRECTIONS[moving.direction as usize];
        let next = (moving.q + dq, moving.r + dr);

        if !contains_cell(cells, next.0, next.1) {
            return Some(path);
        }
        if occupied_except(tiles, next.0, next.1, moving.id) {
            return None;
        }

        moving.q = next.0;
        moving.r = next.1;
        path.push((moving.q, moving.r));
    }
}

fn solves(initial: &[Tile], solution: &[u8], cells: &[Cell]) -> bool {
    let mut tiles = initial.to_vec();
    solution.iter().all(|id| apply_move(&mut tiles, *id, cells)) && tiles.is_empty()
}

fn occupied(tiles: &[Tile], q: i8, r: i8) -> bool {
    tiles.iter().any(|tile| tile.q == q && tile.r == r)
}

fn occupied_except(tiles: &[Tile], q: i8, r: i8, id: u8) -> bool {
    tiles
        .iter()
        .any(|tile| tile.id != id && tile.q == q && tile.r == r)
}

fn contains_cell(cells: &[Cell], q: i8, r: i8) -> bool {
    cells.iter().any(|cell| cell.q == q && cell.r == r)
}

struct XorShift64(u64);

impl XorShift64 {
    fn new(seed: u64) -> Self {
        Self(seed)
    }

    fn next(&mut self) -> u64 {
        let mut value = self.0;
        value ^= value << 13;
        value ^= value >> 7;
        value ^= value << 17;
        self.0 = value;
        value
    }

    fn index(&mut self, length: usize) -> usize {
        (self.next() as usize) % length
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn generated_levels_are_solvable() {
        for level in 1..=20 {
            let mut generator = Generator::new(level);
            let (tiles, solution) = generator.generate();
            assert!(
                solves(&tiles, &solution, &generator.cells),
                "level {level} is not solvable"
            );
            assert!(
                tiles.len()
                    <= usize::from(
                        level_key_count(level)
                            + level_bluff_count(level, level_cells(level, generator.radius).len())
                    )
            );
            assert!(tiles.len() >= usize::from(level_key_count(level)));
            assert_eq!(solution.len(), tiles.len());
            let puzzle = generate_puzzle(level);
            assert_eq!(
                solution.len() + usize::from(puzzle.radius) + 1,
                puzzle.move_limit as usize
            );
        }
    }

    #[test]
    fn generated_levels_begin_with_blocked_tiles() {
        for level in 1..=20 {
            let puzzle = generate_puzzle(level);
            let movable = puzzle
                .tiles
                .iter()
                .filter(|tile| route_steps(&puzzle.tiles, tile, &puzzle.cells).is_some())
                .count();

            assert!(
                movable < puzzle.tiles.len(),
                "level {level} should contain blocked tiles"
            );
        }
    }

    #[test]
    fn generated_levels_mix_open_bluffs_with_blocked_keys() {
        for level in 1..=20 {
            let puzzle = generate_puzzle(level);
            let key_count = level_key_count(level);
            let bluff_count = level_bluff_count(level, puzzle.cells.len());
            let open_bluffs = puzzle
                .tiles
                .iter()
                .filter(|tile| tile.id >= key_count)
                .filter(|tile| route_steps(&puzzle.tiles, tile, &puzzle.cells).is_some())
                .count();
            let blocked_keys = puzzle
                .tiles
                .iter()
                .filter(|tile| tile.id < key_count)
                .filter(|tile| route_steps(&puzzle.tiles, tile, &puzzle.cells).is_none())
                .count();

            assert!(
                bluff_count > key_count,
                "level {level} should contain more bluffs than keys"
            );
            assert!(
                open_bluffs > 0,
                "level {level} should offer an immediately removable bluff"
            );
            assert!(
                blocked_keys > 0,
                "level {level} should retain a hidden key dependency"
            );
        }
    }

    #[test]
    fn generated_level_is_deterministic() {
        assert_eq!(generate_puzzle(7), generate_puzzle(7));
    }

    #[test]
    fn board_and_tile_count_grow_with_difficulty() {
        assert_eq!(
            (generate_puzzle(1).radius, generate_puzzle(1).tiles.len()),
            (2, 14)
        );
        assert_eq!(
            (generate_puzzle(7).radius, generate_puzzle(7).tiles.len()),
            (3, 37)
        );
        assert_eq!(
            (generate_puzzle(15).radius, generate_puzzle(15).tiles.len()),
            (4, 61)
        );
        assert_eq!(
            (generate_puzzle(20).radius, generate_puzzle(20).tiles.len()),
            (4, 61)
        );
    }

    #[test]
    fn generated_levels_leave_less_than_twenty_percent_of_cells_empty() {
        for level in 1..=20 {
            let puzzle = generate_puzzle(level);

            assert!(
                !has_too_many_empty_cells(puzzle.cells.len(), puzzle.tiles.len()),
                "level {level} leaves too many cells empty"
            );
        }
    }

    #[test]
    fn dependency_count_increases_from_stage_five() {
        for level in 5..=20 {
            let puzzle = generate_puzzle(level);
            let key_count = level_key_count(level);
            let blocked_keys = puzzle
                .tiles
                .iter()
                .filter(|tile| tile.id < key_count)
                .filter(|tile| route_steps(&puzzle.tiles, tile, &puzzle.cells).is_none())
                .count();
            let minimum = match level {
                5..=9 => 2,
                10..=14 => 3,
                _ => 4,
            };

            assert!(
                blocked_keys >= minimum,
                "level {level} should begin with at least {minimum} dependent tiles"
            );
        }
    }

    #[test]
    fn generated_levels_scatter_same_direction_tiles() {
        for level in 1..=20 {
            let puzzle = generate_puzzle(level);
            let mut adjacent_pairs = 0;
            let mut same_direction_pairs = 0;

            for (index, left) in puzzle.tiles.iter().enumerate() {
                for right in puzzle.tiles.iter().skip(index + 1) {
                    if hex_distance(left, right) != 1 {
                        continue;
                    }
                    adjacent_pairs += 1;
                    if left.direction == right.direction {
                        same_direction_pairs += 1;
                    }
                }
            }

            assert!(
                same_direction_pairs * 5 <= adjacent_pairs,
                "level {level} clusters too many same-direction tiles"
            );
        }
    }

    #[test]
    fn stages_use_varied_board_shapes_with_holes() {
        let shapes: Vec<Vec<(i8, i8)>> = (1..=5)
            .map(|level| {
                generate_puzzle(level)
                    .cells
                    .into_iter()
                    .map(|cell| (cell.q, cell.r))
                    .collect()
            })
            .collect();

        assert!(shapes.windows(2).all(|pair| pair[0] != pair[1]));
        assert!(!shapes[1].contains(&(0, 0)));
        assert!(!shapes[3].contains(&(0, 0)));
        assert!(shapes[1].iter().any(|&(q, r)| (q + r).abs() > 2));
    }

    #[test]
    fn puzzle_serializes_for_the_browser() {
        let json = serde_json::to_value(generate_puzzle(1)).expect("puzzle should serialize");
        assert!(json["moveLimit"].is_number());
        assert!(json["cells"].is_array());
        assert!(json["tiles"].is_array());
    }
}
