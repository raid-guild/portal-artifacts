"""Fill only missing animatic shots with earlier gameplay captures."""
from pathlib import Path
from PIL import Image, ImageOps

trailer = Path(__file__).resolve().parents[1]
outputs = trailer.parents[1] / 'outputs'
shots = trailer / 'public' / 'shots'
picks = {
    'drive': ('Walker-Cockpit-After.jpg', None, .49),
    'radio': ('Walker-Airship.jpg', (635, 230, 1042, 479), .53),
    'chart': ('Walker-84-Chart.png', (18, 80, 610, 371), .4),
    'drone': ('Walker-Drone-Launch.jpg', None, .44),
    'storm': ('Walker-752-storm-mobile.jpg', (0, 260, 390, 536), .4),
    'sunset': ('Walker-88-Airship.jpg', None, .36),
    'smoke': ('Walker-752-smoke.jpg', None, .55),
    'turn': ('Walker-Steering.jpg', None, .55),
    'lastlight': ('Walker-Opening/desktop-horizon.jpg', None, .65),
}
for shot, (source, crop, y) in picks.items():
    destination = shots / f'{shot}.jpg'
    if not destination.exists():
        with Image.open(outputs / source) as original:
            frame = original.convert('RGB')
            if crop:
                frame = frame.crop(crop)
            frame = ImageOps.fit(frame, (1280, 536), Image.Resampling.LANCZOS, centering=(.5, y))
            frame.save(destination, quality=94)
            print(f'{shot} uses {source}')
