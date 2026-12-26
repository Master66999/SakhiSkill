import os
from pathlib import Path

from sarvamai import SarvamAI


def load_dotenv(path: Path = Path(".env")) -> None:
    """Load key-value pairs from a .env file into os.environ if not already set."""
    if not path.is_file():
        return
    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        if key and value:
            os.environ.setdefault(key, value)


def main() -> None:
    load_dotenv(Path(__file__).with_name(".env"))
    api_key = os.environ.get("SARVAM_API_KEY")
    if not api_key:
        raise SystemExit("SARVAM_API_KEY is not set. Paste your key into .env and try again.")

    client = SarvamAI(api_subscription_key=api_key)
    response = client.chat.completions(
        model="sarvam-105b-conversations",
        messages=[{"role": "user", "content": "Hello! Introduce yourself in one short sentence."}],
    )
    print(response.choices[0].message.content)


if __name__ == "__main__":
    main()
