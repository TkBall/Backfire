// The ten eras. Each one says how big the world is, how the cars feel, and which renderer draws it.
//   k = metres per drawing-board unit, runoff = metres of verge before the barrier,
//   relief/bump = how much of the hills and jumps this era can show.
const small = { k: .42, halfWidth: 6.2, runoff: .3, vmax: 25, accel: 15, grip: 20, carScale: 1.35 };
// `real: true` switches an era from arcade handling to the full car model in dynamics.js.
const big = { k: 2.3, halfWidth: 7.6, runoff: 8, vmax: 74, accel: 19, grip: 27, carScale: 1 };

export const ERAS = [
  { id: 1, year: '1974', name: 'Dots', view: 'Flat 2D, black and white', renderer: 'board', ...small, relief: 0, bump: 0,
    note: 'No processor, no colour, no sprites as we know them. The whole circuit is a string of dots.' },
  { id: 2, year: '1982', name: 'Eight colours', view: 'Flat 2D, chunky colour', renderer: 'board', ...small, relief: 0, bump: 0,
    note: 'Memory is measured in kilobytes. Every tree and grandstand is a handful of blocks.' },
  { id: 3, year: '1989', name: 'Mud and jumps', view: 'Tilted single screen', renderer: 'board', ...small, grip: 15, relief: .11, bump: 1.05,
    note: 'The camera tips over and the ground gains height. Trucks slide, bounce and fly.' },
  { id: 4, year: '1991', name: 'Overhead', view: 'Scrolling top-down', renderer: 'scroll', k: .95, halfWidth: 8, runoff: 3, vmax: 42, accel: 17, grip: 23, carScale: 1.1, relief: 0, bump: 0,
    note: 'The screen now follows you, so the track can be drawn large. This is where the missiles arrived.' },
  { id: 5, year: '1992', name: 'The spinning floor', view: 'Behind the car, flat ground', renderer: 'floor', k: 1.5, halfWidth: 8.6, runoff: 6, vmax: 56, accel: 18, grip: 25, carScale: 1.15, relief: 0, bump: 0,
    note: 'One flat picture, tilted and rotated under you every frame. It is a trick, and it changed everything.' },
  { id: 6, year: '1993', name: 'Polygons', view: '3D, flat-shaded', renderer: 'world', ...big, relief: 1, bump: .8,
    note: 'Real three-dimensional space at last. There is no texture anywhere, only coloured triangles.' },
  { id: 7, year: '1997', name: 'Textures', view: '3D, wobbly and textured', renderer: 'world', ...big, relief: 1, bump: .8,
    note: 'Pictures are stretched over the triangles. The maths is rounded off, so walls shimmer and corners jitter.' },
  { id: 8, year: '2002', name: 'Chrome', view: '3D, smooth and shiny', renderer: 'world', ...big, real: true, relief: 1, bump: .3,
    note: 'Curves look curved, paint reflects the sky, and the sun leaves flares on a lens that is not there.' },
  { id: 9, year: '2011', name: 'Shadows and bloom', view: '3D, lit and graded', renderer: 'world', ...big, real: true, relief: 1, bump: .3,
    note: 'Every object casts a shadow, highlights bleed, and everything is graded like a film trailer.' },
  { id: 10, year: 'Today', name: 'Behind the wheel', view: 'In the car', renderer: 'world', ...big, real: true, relief: 1, bump: .3,
    note: 'Photographed skies, scanned road surfaces, and your own hands on the wheel. Same circuit. Look how far it came.' },
];
