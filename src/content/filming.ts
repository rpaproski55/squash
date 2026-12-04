/*
 * How to film a clip for coaching. Plain data, in our own words, so the
 * guide screen (and later the upload flow) read from one place.
 */
export interface FilmingTip { title: string; detail: string }

export const FILMING = {
  intro: 'A steady phone behind the court sees what a coach would: where the ball lands and how you move.',
  tips: [
    { title: 'Behind the back wall', detail: 'Phone on the glass, centred, as high as you can get it: a clip-on mount or a tripod at head height or above.' },
    { title: 'Whole court in view', detail: 'Landscape. Front wall, tin and both side walls in frame, plus the service boxes.' },
    { title: 'Steady and bright', detail: 'No hand-holding. 1080p; 60 fps if your phone offers it. Lights on full.' },
    { title: '30 to 90 seconds', detail: 'One drill set or two to four rallies. Trim the dead time before sending.' },
    { title: 'Stand out', detail: 'In a game, wear a colour your opponent is not wearing. You will say which player you are.' },
  ],
  avoid: ['Zooming in during the clip', 'Filming through a dirty or scratched part of the glass', 'Clips longer than 3 minutes'],
} as const satisfies { intro: string; tips: FilmingTip[]; avoid: readonly string[] }
