// Measured from each photographed sky: where the sun is, its colour and strength, and the haze at the horizon.
export const SKIES = {
  day:       { file: 'day', sun: [.554, .742, .377], light: [1, .95, .86], power: 4.2, ambient: 1, haze: [.52, .60, .74], fog: .0009, exposure: 1 },
  day2:      { file: 'day2', sun: [.633, .45, .741], light: [1, .93, .82], power: 4, ambient: 1, haze: [.56, .67, .78], fog: .0009, exposure: 1 },
  golden:    { file: 'golden', sun: [.794, .3, .575], light: [1, .78, .52], power: 4.4, ambient: .85, haze: [.72, .62, .46], fog: .0013, exposure: 1 },
  dawn:      { file: 'dawn', sun: [.778, .26, .614], light: [1, .76, .54], power: 3.6, ambient: .9, haze: [.60, .53, .47], fog: .0015, exposure: 1.4 },
  sunset:    { file: 'sunset', sun: [.807, .17, .588], light: [1, .62, .38], power: 3.6, ambient: .85, haze: [.62, .5, .45], fog: .0014, exposure: 1.2 },
  dusk:      { file: 'dusk', sun: [.788, .2, .585], light: [1, .56, .5], power: 1.5, ambient: .8, haze: [.34, .24, .29], fog: .0018, exposure: 1.45 },
  overcast:  { file: 'overcast', sun: [.5, .74, .45], light: [.92, .96, 1], power: .9, ambient: 1.05, haze: [.42, .45, .50], fog: .0026, exposure: 1.05 },
  overcast2: { file: 'overcast', sun: [.6, .6, .5], light: [1, .95, .86], power: 2, ambient: 1, haze: [.44, .46, .49], fog: .0015, exposure: 1.05 },
};
