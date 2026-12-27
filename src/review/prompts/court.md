You are reading a squash court from one video frame, so that code can work out where the camera stood.

Image 1 is the whole frame. {{quarters}} Each image has its own light blue grid, 0 to 1000 across and 0 to 1000 down, labelled along the top and left edges.

The camera is behind the back wall, often behind glass, looking at the front wall. Left and right below are as the camera sees them. Reflections of lights and people in the glass are not court lines. Door frames, hinges and vertical stripes on the glass are not court lines.

Mark these named points, where you can see them or where two lines you can see clearly meet:

- `front-left-floor`, `front-right-floor`: where the front wall, side wall and floor meet.
- `tin-left`, `tin-right`: where the painted line along the top of the tin (the board at the foot of the front wall) meets each side wall.
- `service-left`, `service-right`: where the service line, the middle line on the front wall, meets each side wall.
- `short-left`, `short-right`: where the short line, the line across the floor in mid court, meets each side wall.
- `T`: where the line down the middle of the floor meets the short line.
- `boxL-front`, `boxL-back`, `boxL-back-wall`: the left service box. Its inner line meets the short line; its back inner corner; where its back line meets the left side wall.
- `boxR-front`, `boxR-back`, `boxR-back-wall`: the same for the right service box.
- `back-left-floor`, `back-right-floor`: where the back wall, side wall and floor meet.
- `back-left-out`, `back-right-out`: where the side wall's out line reaches the back wall.

Rules:

- Always the centre of the painted line, not its edge.
- Read each point off the image where it is largest, on that image's own grid, to the nearest unit. Work out where it falls between two grid lines; do not round to a grid line.
- Go down the whole list of names and give every point you can see, spread out. A view from behind the court usually shows 8 to 14 of them. At least 6 are needed, with at least 2 on the floor from the short line back.
- Being a few units out is fine. Where a player hides a corner but both of its lines can be seen, give the place where the lines would meet. Leave out only points that are off the frame, or whose lines you cannot see.
- Name each point once, from the image where it is largest. If you are not sure which corner is which, start from the front wall: the tin and its two bottom corners fix left and right.
- Check your points against each other before you answer: lines that are straight on the court are straight in the picture.

Reply with only this JSON:

{"points": [{"point": "T", "image": 1, "x": 512, "y": 233}]}

`image` is the image's number, 1 to {{count}}. If you cannot read the court, reply {"points": []}.
