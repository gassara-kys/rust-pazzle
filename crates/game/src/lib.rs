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
#[serde(rename_all = "camelCase")]
pub struct Puzzle {
    pub level: u8,
    pub title: String,
    pub radius: u8,
    pub move_limit: u16,
    pub tiles: Vec<Tile>,
}

pub fn generate_puzzle(level: u8) -> Puzzle {
    let level = level.clamp(1, 20);
    let mut generator = Generator::new(level);
    let (mut tiles, solution) = generator.generate();
    tiles.sort_by_key(|tile| tile.id);

    debug_assert!(solves(&tiles, &solution, generator.radius));

    Puzzle {
        level,
        title: level_title(level).to_owned(),
        radius: generator.radius as u8,
        move_limit: solution.len() as u16 + generator.radius as u16 + 1,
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
        1..=6 => 4 + ((level - 1) / 3),
        7..=14 => 6 + ((level - 7) / 3),
        _ => 9 + ((level - 15) / 3),
    }
}

fn level_bluff_count(level: u8) -> u8 {
    match level {
        1..=6 => 5 + ((level - 1) / 2),
        7..=14 => 8 + ((level - 7) / 2),
        _ => 13 + (level - 15),
    }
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

struct Generator {
    rng: XorShift64,
    radius: i8,
    key_count: u8,
    bluff_count: u8,
}

struct BluffRoute {
    tile: Tile,
    cells: Vec<(i8, i8)>,
    blocked_routes: usize,
}

impl Generator {
    fn new(level: u8) -> Self {
        Self {
            rng: XorShift64::new(0x7A11_DA7A_C0DE_0000 ^ u64::from(level)),
            radius: level_radius(level),
            key_count: level_key_count(level),
            bluff_count: level_bluff_count(level),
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

        let mut protected_bluff_routes = Vec::new();
        for id in self.key_count..tile_count {
            let Some((tile, route)) = self.open_bluff_route(&tiles, id, &protected_bluff_routes)
            else {
                break;
            };

            protected_bluff_routes.extend(route);
            tiles.push(tile);
            solution.push(id);
        }

        solution.reverse();
        (tiles, solution)
    }

    fn open_key_route(&mut self, tiles: &[Tile], id: u8) -> Option<Tile> {
        let open_paths: Vec<Vec<(i8, i8)>> = tiles
            .iter()
            .filter_map(|tile| route_cells(tiles, tile, self.radius))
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

        let index = self.rng.index(best_routes.len());
        Some(best_routes.swap_remove(index))
    }

    fn open_bluff_route(
        &mut self,
        tiles: &[Tile],
        id: u8,
        protected_routes: &[(i8, i8)],
    ) -> Option<(Tile, Vec<(i8, i8)>)> {
        let open_paths: Vec<Vec<(i8, i8)>> = tiles
            .iter()
            .filter_map(|tile| route_cells(tiles, tile, self.radius))
            .collect();
        let routes: Vec<BluffRoute> = self
            .route_candidates(tiles, id, 1)
            .into_iter()
            .filter(|(tile, _)| !protected_routes.contains(&(tile.q, tile.r)))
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
        let shortest_route = routes
            .iter()
            .filter(|route| route.blocked_routes == fewest_blocked)
            .map(|route| route.cells.len())
            .min()?;
        let mut best_routes: Vec<(Tile, Vec<(i8, i8)>)> = routes
            .into_iter()
            .filter_map(|route| {
                (route.blocked_routes == fewest_blocked && route.cells.len() == shortest_route)
                    .then_some((route.tile, route.cells))
            })
            .collect();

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

        for q in -self.radius..=self.radius {
            for r in -self.radius..=self.radius {
                if !inside(q, r, self.radius) || occupied(tiles, q, r) {
                    continue;
                }
                for direction in 0..DIRECTIONS.len() {
                    let tile = Tile {
                        id,
                        q,
                        r,
                        direction: direction as u8,
                    };
                    if let Some(route) = route_cells(tiles, &tile, self.radius)
                        && route.len() + 1 >= minimum_steps
                    {
                        routes.push((tile, route));
                    }
                }
            }
        }

        routes
    }
}

fn apply_move(tiles: &mut Vec<Tile>, id: u8, radius: i8) -> bool {
    let Some(index) = tiles.iter().position(|tile| tile.id == id) else {
        return false;
    };
    if route_steps(tiles, &tiles[index], radius).is_none() {
        return false;
    }

    tiles.remove(index);
    true
}

fn route_steps(tiles: &[Tile], tile: &Tile, radius: i8) -> Option<usize> {
    route_cells(tiles, tile, radius).map(|cells| cells.len() + 1)
}

fn route_cells(tiles: &[Tile], tile: &Tile, radius: i8) -> Option<Vec<(i8, i8)>> {
    let mut moving = tile.clone();
    let mut path = Vec::new();

    loop {
        let (dq, dr) = DIRECTIONS[moving.direction as usize];
        let next = (moving.q + dq, moving.r + dr);

        if !inside(next.0, next.1, radius) {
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

fn solves(initial: &[Tile], solution: &[u8], radius: i8) -> bool {
    let mut tiles = initial.to_vec();
    solution
        .iter()
        .all(|id| apply_move(&mut tiles, *id, radius))
        && tiles.is_empty()
}

fn occupied(tiles: &[Tile], q: i8, r: i8) -> bool {
    tiles.iter().any(|tile| tile.q == q && tile.r == r)
}

fn occupied_except(tiles: &[Tile], q: i8, r: i8, id: u8) -> bool {
    tiles
        .iter()
        .any(|tile| tile.id != id && tile.q == q && tile.r == r)
}

fn inside(q: i8, r: i8, radius: i8) -> bool {
    q.abs() <= radius && r.abs() <= radius && (q + r).abs() <= radius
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
                solves(&tiles, &solution, generator.radius),
                "level {level} is not solvable"
            );
            assert_eq!(
                tiles.len(),
                usize::from(level_key_count(level) + level_bluff_count(level))
            );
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
                .filter(|tile| route_steps(&puzzle.tiles, tile, puzzle.radius as i8).is_some())
                .count();

            assert!(
                movable < puzzle.tiles.len(),
                "level {level} should contain blocked tiles"
            );
        }
    }

    #[test]
    fn generated_levels_mix_many_open_bluffs_with_blocked_keys() {
        for level in 1..=20 {
            let puzzle = generate_puzzle(level);
            let key_count = level_key_count(level);
            let bluff_count = level_bluff_count(level);
            let open_bluffs = puzzle
                .tiles
                .iter()
                .filter(|tile| tile.id >= key_count)
                .filter(|tile| route_steps(&puzzle.tiles, tile, puzzle.radius as i8).is_some())
                .count();
            let blocked_keys = puzzle
                .tiles
                .iter()
                .filter(|tile| tile.id < key_count)
                .filter(|tile| route_steps(&puzzle.tiles, tile, puzzle.radius as i8).is_none())
                .count();

            assert!(
                bluff_count > key_count,
                "level {level} should contain more bluffs than keys"
            );
            assert_eq!(
                open_bluffs,
                usize::from(bluff_count),
                "all level {level} bluffs should be immediately removable"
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
            (2, 9)
        );
        assert_eq!(
            (generate_puzzle(7).radius, generate_puzzle(7).tiles.len()),
            (3, 14)
        );
        assert_eq!(
            (generate_puzzle(15).radius, generate_puzzle(15).tiles.len()),
            (4, 22)
        );
        assert_eq!(
            (generate_puzzle(20).radius, generate_puzzle(20).tiles.len()),
            (4, 28)
        );
    }

    #[test]
    fn puzzle_serializes_for_the_browser() {
        let json = serde_json::to_value(generate_puzzle(1)).expect("puzzle should serialize");
        assert!(json["moveLimit"].is_number());
        assert!(json["tiles"].is_array());
    }
}
