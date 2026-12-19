"""Extract three bands at 30 samples per second for offline playback."""
from pathlib import Path
import subprocess
import numpy as np

assets = Path(__file__).resolve().parents[1] / "assets"
pcm = subprocess.check_output([
    "ffmpeg", "-v", "error", "-i", str(assets / "cinematic-02.mp3"),
    "-ac", "1", "-ar", "12000", "-f", "f32le", "-"
])
x = np.frombuffer(pcm, dtype="<f4")
frames = np.lib.stride_tricks.sliding_window_view(np.pad(x, (512, 512)), 1024)[::400]
freq = np.fft.rfftfreq(1024, 1 / 12000)
power = abs(np.fft.rfft(frames * np.hanning(1024))) ** 2
bands = []
for low, high in [(28, 140), (140, 1600), (3200, 5700)]:
    energy = np.sum(power[:, (freq > low) & (freq <= high)], axis=1)
    y = np.log1p(np.sqrt(energy))
    a, b = np.percentile(y, [3, 99.5])
    bands.append(np.clip((y - a) / max(b - a, 1e-12), 0, 1))
np.round(np.array(bands).T * 255).astype("uint8").tofile(assets / "pulse.bin")
