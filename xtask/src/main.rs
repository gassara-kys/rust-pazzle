use std::{
    env, fs,
    process::{Command, ExitCode, Stdio},
};

use hex_drift_game::generate_puzzle;

fn main() -> ExitCode {
    let task = env::args().nth(1).unwrap_or_else(|| "help".to_owned());
    let result = match task.as_str() {
        "dev" => run("cargo", &["run", "-p", "hex-drift-server"]),
        "test" => sequence(&[
            ("cargo", &["test", "--workspace"][..]),
            ("npm", &["test"][..]),
        ]),
        "check" => sequence(&[
            ("cargo", &["fmt", "--all", "--", "--check"][..]),
            (
                "cargo",
                &[
                    "clippy",
                    "--workspace",
                    "--all-targets",
                    "--",
                    "-D",
                    "warnings",
                ][..],
            ),
            ("cargo", &["test", "--workspace"][..]),
            ("npm", &["test"][..]),
        ]),
        "docker" => run("docker", &["compose", "up", "--build"]),
        "setup" => sequence(&[
            ("rustup", &["target", "add", "wasm32-unknown-unknown"][..]),
            (
                "cargo",
                &["install", "worker-build", "--version", "0.8.5", "--locked"][..],
            ),
            ("npm", &["ci"][..]),
        ]),
        "worker-dev" => run("npx", &["wrangler", "dev"]),
        "worker-build" => run_in("apps/worker", "worker-build", &["--release"]),
        "export-puzzles" => export_puzzles(),
        "deploy" => run("npx", &["wrangler", "deploy"]),
        "help" | "--help" | "-h" => {
            print_help();
            Ok(())
        }
        unknown => Err(format!("unknown task: {unknown}")),
    };

    match result {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("xtask: {error}");
            ExitCode::FAILURE
        }
    }
}

fn export_puzzles() -> Result<(), String> {
    let puzzles: Vec<_> = (1..=20).map(generate_puzzle).collect();
    let json = serde_json::to_string_pretty(&puzzles)
        .map_err(|error| format!("failed to serialize puzzles: {error}"))?;
    fs::write("public/puzzles.json", format!("{json}\n"))
        .map_err(|error| format!("failed to write public/puzzles.json: {error}"))
}

fn sequence(commands: &[(&str, &[&str])]) -> Result<(), String> {
    for (program, arguments) in commands {
        run(program, arguments)?;
    }
    Ok(())
}

fn run(program: &str, arguments: &[&str]) -> Result<(), String> {
    let mut command = Command::new(program);
    run_command(&mut command, program, arguments)
}

fn run_in(directory: &str, program: &str, arguments: &[&str]) -> Result<(), String> {
    let mut command = Command::new(program);
    command.current_dir(directory);
    run_command(&mut command, program, arguments)
}

fn run_command(command: &mut Command, program: &str, arguments: &[&str]) -> Result<(), String> {
    println!("> {program} {}", arguments.join(" "));
    let status = command
        .args(arguments)
        .stdin(Stdio::inherit())
        .stdout(Stdio::inherit())
        .stderr(Stdio::inherit())
        .status()
        .map_err(|error| format!("failed to start {program}: {error}"))?;

    status
        .success()
        .then_some(())
        .ok_or_else(|| format!("{program} exited with {status}"))
}

fn print_help() {
    println!(
        "\
HEX DRIFT tasks

  cargo task dev           Start the Tokio web server
  cargo task test          Run Rust and browser-game tests
  cargo task check         Run formatting, clippy, and tests
  cargo task docker        Build and start with Docker Compose
  cargo task setup         Install Worker development tools
  cargo task worker-dev    Start the Cloudflare Worker locally
  cargo task worker-build  Build the Cloudflare Worker
  cargo task export-puzzles Export static puzzle data for Sites
  cargo task deploy        Deploy to Cloudflare Workers"
    );
}
