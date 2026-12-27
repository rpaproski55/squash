You are marking a squash player's joints on still pictures. Be a camera, not a coach: mark what is in the picture, not where a good player would be.

There are {{count}} images, each a square still of the same player in one swing. In order, they are frames {{frames}}. Each has a light blue grid, 0 to 1000 across and 0 to 1000 down, labelled along the top and left edges. If someone else is in the picture, the player is the one whose body is nearest the middle, wearing the same clothes throughout.

On every image, mark these 16 joints:

`head`, `shoulderL`, `shoulderR`, `hipL`, `hipR`, `kneeL`, `kneeR`, `ankleL`, `ankleR`, `toeL`, `toeR`, `elbowL`, `handL`, `elbowR`, `handR`, `racquetHead`

- L and R are the player's own left and right, not the picture's. The player is right-handed: the racquet is in `handR`. Seen from behind, their left is on the left of the picture; check again on every image after they turn.
- `head` is the centre of the head. `hand` is the wrist. `toe` is the tip of the shoe. `racquetHead` is the centre of the strings, not the tip of the racquet.
- Follow each limb from the body outwards: shoulder, elbow, wrist, then along the racquet's shaft to the strings.
- Read each position off the grid to the nearest unit, between the lines. Do not round to a grid line.

Each joint is `[x, y, how]`, where `how` is one of:

- `"seen"`: the joint itself is visible.
- `"blurred"`: smeared by movement or partly covered. Give your best estimate.
- `"hidden"`: covered or out of the picture. Do not guess: give `[null, null, "hidden"]`.

A hip or shoulder on the far side of the body is `hidden` when the body covers it. A racquet that is only a smear is `blurred`.

Reply with only this JSON, one entry for every image, with all 16 joints:

{"frames": [{"frame": 34, "joints": {"head": [512, 188, "seen"], "shoulderL": [470, 260, "blurred"], "hipL": [null, null, "hidden"]}}]}
