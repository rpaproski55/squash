You are timing one squash swing from video frames.

The images are sheets of consecutive stills, read left to right, then top to bottom, then on to the next sheet. The number in the corner of each still is its frame number. The clip runs at {{fps}} frames a second. Near the hit every frame is shown; at the start and end a few are skipped, so check the numbers. The stills follow one player, who is in the middle. Ignore anyone else.

The player says they hit the ball at about frame {{tapped}}.

Go through every still in order before you answer. Watch the hitting hand and the racquet. The player is right-handed.

Find five moments, each a frame that is shown:

- `ready`: going back from the hit, the first pause before the move to this ball. It may be rough.
- `backswing`: the last frame before the racquet pushes forward into the ball. If the racquet loops and runs straight on into the hit without stopping, that loop is already the forward swing, and the backswing is before it.
- `contact`: the ball is on the strings, or the nearest frame to it. Within {{shift}} frames of {{tapped}}.
- `follow`: the end of the swing. The hitting hand has come round in front of the body and has slowed down. This is later than the arm at full stretch.
- `recovery`: the front foot first leaves the floor on the step that carries the body back to the middle of the court. A step that is part of the follow-through does not count. It may be rough.

They come in that order, each on a later frame than the one before.

Say `seen` when you can name the moment to within 2 frames, `blurred` when you are less sure. Do not claim more than you can see.

Also say what the shot is: `forehand-drive` for a forehand hit after the bounce towards the front wall, `other` for a backhand, a serve, a volley, a drop, a boast or a lob, or if there is no shot.

Reply with only this JSON:

{"shot": "forehand-drive", "moments": {"ready": {"frame": 12, "seen": "blurred"}, "backswing": {"frame": 30, "seen": "seen"}, "contact": {"frame": 34, "seen": "seen"}, "follow": {"frame": 39, "seen": "seen"}, "recovery": {"frame": 52, "seen": "blurred"}}}
