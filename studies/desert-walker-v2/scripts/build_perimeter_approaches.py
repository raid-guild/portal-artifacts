"""Reconstruct the chapter approach fixtures from one route through the basin."""
from copy import deepcopy
import json
import math
from pathlib import Path

FIXTURES = Path(__file__).resolve().parent.parent / 'game-tests' / 'fixtures'
SAVES = {
    'archive': 'Walker-8-Archive.json',
    'greenhouse': 'Walker-84-Greenhouse.json',
    'relay': 'Walker-84-Relay.json',
    'watchtower': 'Walker-84-Watchtower.json',
}
# A moderate rate on open sand, with weather holds and on-foot stops counted separately.
SPEED = .34
STORM_STARTS = [
    420 + cycle * 1570 + offset
    for cycle in range(20)
    for offset in (0, 490, 1060)
]
STORM_LENGTH = 110
START_HOUR = 16.8


def interpolate(a, b, fraction):
    return tuple(x + (y - x) * fraction for x, y in zip(a, b))


def bend(before, corner, after):
    reach = min(12, math.dist(before, corner) / 3, math.dist(after, corner) / 3)
    entry = interpolate(corner, before, reach / math.dist(before, corner))
    exit_point = interpolate(corner, after, reach / math.dist(after, corner))
    for i in range(5):
        fraction = i / 4
        yield interpolate(
            interpolate(entry, corner, fraction),
            interpolate(corner, exit_point, fraction),
            fraction,
        )


def hour_at(seconds):
    return round((START_HOUR + seconds / 300) % 24, 3)


def travel_time(elapsed, distance):
    remaining = distance / SPEED
    for storm in STORM_STARTS:
        if elapsed >= storm + STORM_LENGTH:
            continue
        clear = max(0, storm - elapsed)
        if clear >= remaining:
            break
        remaining -= clear
        elapsed = storm + STORM_LENGTH
    return elapsed + remaining


def clear_approach(elapsed):
    # Enough time to inspect the chart and begin the survey under a clear sky.
    for storm in STORM_STARTS:
        if storm - 120 <= elapsed < storm + STORM_LENGTH:
            return storm + STORM_LENGTH + 15
    return elapsed


def trail_prints(route):
    prints = []
    distance = .7
    for nearer, farther in zip(reversed(route[1:]), reversed(route[:-1])):
        length = math.dist(nearer, farther)
        if length == 0:
            continue
        yaw = math.atan2(nearer[1] - farther[1], farther[0] - nearer[0])
        while distance <= length and len(prints) < 36:
            x, z = interpolate(nearer, farther, distance / length)
            side = 1.83 if len(prints) % 2 else -1.83
            prints.append({
                'id': 100_000 + len(prints),
                'worldX': round(x + side * math.sin(yaw), 3),
                'worldZ': round(z + side * math.cos(yaw), 3),
                'yaw': round(yaw, 6),
            })
            distance += .52
        if len(prints) == 36:
            break
        distance -= length
    return prints[::-1]


def main():
    fixtures = {key: json.loads((FIXTURES / name).read_text()) for key, name in SAVES.items()}
    arrival = {
        key: (slot['journey']['pose']['x'], slot['journey']['pose']['z'])
        for key, slot in fixtures.items()
    }
    # Round the turns between stops. Keep the actual boarding and approach points as anchors.
    legs = [
        ('wreck', [(-34, -5), (-76, -24), (-113, -55)], 100, 'glass'),
        ('ridge', [(-124, -43), (-147, -51), (-198, -74), (-232, -98)], 80, 'flower'),
        ('pump', [(-247, -87), (-275, -119), (-353, -181), (-405, -233), (-448, -258)], 140, 'mineral'),
        ('hollow', [(-471, -245), (-511, -262), (-577, -324), (-608, -377)], 95, 'worm'),
        ('archive', [(-631, -364), (-642, -312), (-627, -238), (-631, -195), (-643, -190), arrival['archive']], 0, None),
        ('archive', [(-708, -190), (-744, -190)], 125, 'foil'),
        ('greenhouse', [(-756, -165), (-802, -177), (-866, -204), (-912, -212),
                        (-935, -221), arrival['greenhouse']], 0, None),
        ('greenhouse', [(-935, -242)], 115, 'root'),
        ('relay', [(-953, -238), (-979, -219), (-1035, -150), (-1036, -104),
                   (-1043, -75), (-1065, -65), arrival['relay']], 0, None),
        ('relay', [(-1065, -85)], 110, 'wheel'),
        ('watchtower', [(-1081, -80), (-1114, -98), (-1174, -146), (-1216, -172),
                        (-1230, -185), arrival['watchtower']], 0, None),
    ]
    route = [(0, 0)]
    elapsed = 25
    filing_times = {}
    samples = []
    odometer = 0
    for site, waypoints, visit_seconds, sample in legs:
        controls = [route[-1], *waypoints]
        leg = [point for i in range(1, len(controls) - 1) for point in bend(*controls[i-1:i+2])]
        leg.append(controls[-1])
        for end in leg:
            start = route[-1]
            length = math.dist(start, end)
            steps = max(1, math.ceil(length / 12))
            route.extend(interpolate(start, end, i / steps) for i in range(1, steps + 1))
            odometer += length
            elapsed = travel_time(elapsed, length)
        if sample:
            samples.append(sample)
            elapsed = clear_approach(elapsed)
            elapsed += visit_seconds
            filing_times[site] = round(elapsed)
            continue

        elapsed = clear_approach(elapsed)
        journey = fixtures[site]['journey']
        journey.update(
            distance=round(odometer, 3),
            hour=hour_at(elapsed),
            route=[{'x': round(x, 3), 'z': round(z, 3)} for x, z in route],
            prints=trail_prints(route),
        )
        log = journey['fieldLog']
        log.update(
            journeySeconds=round(elapsed),
            seenHour=hour_at(filing_times['wreck'] - 100),
            recoveredHour=hour_at(filing_times['wreck']),
            relayReceived=True,
            samples=samples.copy(),
            flowersShown=True,
            wormsShown=True,
        )
        papers = {key: timestamp for key, timestamp in filing_times.items() if key != 'wreck'}
        log['chapter'].update(
            layout={"version": 1, "seed": 0},
            visited=list(papers),
            surveyed=list(papers),
            papers=list(papers),
            paperTimes=papers,
        )
        if site == 'greenhouse':
            # A separate branch after filing the archive. Intercept the ordinary
            # seeded route in daylight without adding a marker or runtime override.
            slot = deepcopy(fixtures[site])
            slot.update(id='perimeter-crossing', name='8.4 · Crossing tracks')
            trial = slot['journey']
            track = route[:route.index((-744, -190)) + 1]
            track += [(-735, -182), (-726, -171), (-722, -162), (-717, -156), (-708, -150)]
            seconds = 5051
            trial.update(
                pose={'x': -708, 'z': -150, 'yaw': 2.65}, throttle=.65,
                route=[{'x': round(x, 3), 'z': round(z, 3)} for x, z in track],
                distance=round(sum(math.dist(a, b) for a, b in zip(track, track[1:])), 3),
                hour=hour_at(seconds), prints=trail_prints(track),
            )
            trial['fieldLog'].update(journeySeconds=seconds, waypoint='off')
            trial["fieldLog"]["chapter"]["layout"] = {"version": 1, "seed": 47}
            (FIXTURES / 'Walker-84-Crossing.json').write_text(
                json.dumps(slot, ensure_ascii=False, indent=2) + '\n')
        path = FIXTURES / SAVES[site]
        path.write_text(json.dumps(fixtures[site], ensure_ascii=False, indent=2) + '\n')


    # Continue the same crossing after filing the tower's night-watch sheet.
    slot = deepcopy(fixtures['watchtower'])
    slot.update(id='perimeter-lab-seven', name='8.5–8.6 · Lab 7 approach')
    trial = slot['journey']
    track = [(point['x'], point['z']) for point in trial['route']]
    controls = [(-1230, -207), (-1256, -209), (-1300, -235), (-1372, -286),
                (-1430, -326), (-1460, -340)]
    elapsed = trial['fieldLog']['journeySeconds'] + 100
    filed_tower = round(elapsed)
    distance = trial['distance']
    for end in controls:
        start = track[-1]
        length = math.dist(start, end)
        steps = max(1, math.ceil(length / 12))
        track.extend(interpolate(start, end, i / steps) for i in range(1, steps + 1))
        elapsed = travel_time(elapsed, length)
        distance += length
    elapsed = clear_approach(elapsed)
    trial.update(
        pose={'x': -1460, 'z': -340, 'yaw': -math.pi / 2},
        throttle=.72, distance=round(distance, 3), hour=15,
        route=[{'x': round(x, 3), 'z': round(z, 3)} for x, z in track],
        prints=trail_prints(track),
    )
    log = trial['fieldLog']
    log.update(journeySeconds=round(elapsed), waypoint='lab')
    chapter = log['chapter']
    for key in ('visited', 'surveyed', 'papers'):
        chapter[key].append('watchtower')
    chapter['paperTimes']['watchtower'] = filed_tower
    (FIXTURES / 'Walker-86-Lab.json').write_text(
        json.dumps(slot, ensure_ascii=False, indent=2) + '\n')

    # Free-drive test on the direct Sirocco bearing with field gear already fitted.
    slot = json.loads((FIXTURES / 'Walker-8-Seeded-Wells.json').read_text())
    slot.update(id='perimeter-wilds', name='8.4 · Wild beds')
    track = [(-x, 0) for x in range(0, 41, 8)]
    journey = slot['journey']
    journey.update(pose=dict(x=-40, z=0, yaw=0), distance=40, hour=14, throttle=.75,
                   route=[dict(x=x, z=z) for x, z in track], prints=trail_prints(track))
    journey['fieldLog'].update(wormsShown=True, journeySeconds=120)
    chapter = journey['fieldLog']['chapter']
    chapter.update(visited=['pump'], surveyed=['pump'])
    (FIXTURES / 'Walker-84-Wilds.json').write_text(
        json.dumps(slot, ensure_ascii=False, indent=2) + '\n')


if __name__ == '__main__':
    main()
