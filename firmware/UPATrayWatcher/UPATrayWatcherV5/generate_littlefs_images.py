import subprocess
import sys
import os

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))

# Partition scheme presets for 4MB ESP32: (name, description, fs_bytes, has_ota)
PRESETS = {
    "min_spiffs": ("Minimal SPIFFS", "1.9MB APP with OTA / 190KB SPIFFS", 194560, True),
    "default":    ("Default", "1.2MB APP / 1.5MB SPIFFS", 1572864, True),
    "minimal":    ("Minimal", "1.3MB APP / 700KB SPIFFS", 716800, False),
    "no_ota":     ("No OTA", "2MB APP / 2MB SPIFFS", 2097152, False),
    "huge_app":   ("Huge APP", "3MB No OTA / 1MB SPIFFS", 1048576, False),
}

PROJECTS = ["UPATrayWatcherV5Bridge", "UPATrayWatcherV5Node", "UPATrayWatcherV5Repeater"]

def main():
    if len(sys.argv) > 1 and sys.argv[1] in ("-h", "--help"):
        print("Usage: python generate_littlefs_images.py [preset]")
        print()
        print("Generate LittleFS images for all V5 projects.")
        print()
        print("Presets (default: min_spiffs):")
        for name, (title, desc, size, ota) in PRESETS.items():
            ota_label = "OTA" if ota else "no OTA"
            print(f"  {name:<15s} {title:<20s} {size:>8d} B  ({desc})  [{ota_label}]")
        print()
        print("Output files are written as <project>.littlefs.bin in each project folder.")
        return

    preset_name = sys.argv[1] if len(sys.argv) > 1 else "min_spiffs"
    if preset_name not in PRESETS:
        print(f"Unknown preset: {preset_name}")
        print("Available presets:", ", ".join(PRESETS.keys()))
        sys.exit(1)

    name, desc, fs_size, has_ota = PRESETS[preset_name]
    # Leave 4 KB headroom for OTA overhead when partition supports OTA
    if has_ota:
        fs_size = max(16384, fs_size - 4096)
    print(f"Preset: {name} ({desc})")
    print(f"Filesystem image size: {fs_size} bytes (partition: {PRESETS[preset_name][2]}, headroom: {PRESETS[preset_name][2] - fs_size} B)")
    if not has_ota:
        print("WARNING: This partition scheme does NOT support OTA.")
    print()

    for project in PROJECTS:
        data_dir = os.path.join(SCRIPT_DIR, project, "data")
        out_file = os.path.join(SCRIPT_DIR, project, f"{project}.littlefs.bin")

        if not os.path.isdir(data_dir):
            print(f"SKIP {project}: data/ directory not found")
            continue

        print(f"Generating {project}.littlefs.bin ...")
        result = subprocess.run(
            ["python3", "-m", "littlefs_tools", "create",
             "--fs-size", str(fs_size),
             "-s", data_dir,
             "-i", out_file],
            capture_output=True, text=True, timeout=60,
        )

        if result.returncode == 0:
            actual_size = os.path.getsize(out_file)
            pct = 100.0 * actual_size / fs_size
            print(f"  OK  {out_file}")
            print(f"  Size: {actual_size}/{fs_size} bytes ({pct:.1f}% of partition)")
        else:
            print(f"  FAILED (exit {result.returncode})")
            if result.stdout:
                for line in result.stdout.strip().splitlines():
                    print(f"  {line}")
            if result.stderr:
                for line in result.stderr.strip().splitlines():
                    print(f"  ERR: {line}")

    print()
    print("Done.")

if __name__ == "__main__":
    main()
