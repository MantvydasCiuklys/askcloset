"""Run independent browser checks against a running AskCloset instance."""
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

root = Path(__file__).resolve().parents[1]


def run(path):
    result = subprocess.run(
        [sys.executable, str(path)], cwd=root, capture_output=True, text=True
    )
    if result.returncode:
        return path.name, result.stdout + result.stderr
    return path.name, None


if __name__ == "__main__":
    # The local image service can process two analyses at a time.
    tests = sorted((root / "tests").glob("*smoke.py"))
    failures = 0
    with ThreadPoolExecutor(max_workers=2) as pool:
        results = [pool.submit(run, path) for path in tests]
        for future in as_completed(results):
            name, error = future.result()
            if error is not None:
                failures += 1
                print(f"FAILED {name}\n{error}", flush=True)
            else:
                print(f"Passed {name}", flush=True)
    print(f"{len(tests)-failures} of {len(tests)} browser suites passed")
    sys.exit(1 if failures or not tests else 0)
