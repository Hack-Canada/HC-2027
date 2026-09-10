export type FeaturedProject = {
  name: string;
  creators: string[];
  description: string;
  source: string;
  card: { x: number; y: number; rotation: number };
};

// Project details and creator names from the teams' Devpost submissions.
export const featuredProjects = {
  wallhacks: {
    name: 'Wallhacks',
    creators: ['Zane Beeai', 'JaxonKaz Kazakevicius', 'Sebastian Arellano-Rubach', 'Milind Maheshwari'],
    description: 'Wallhacks uses five radar sensors to detect people behind non-metal obstacles. AR headsets show their positions as live markers and a confidence heatmap, with multiple users sharing the same view.',
    source: 'https://devpost.com/software/wyfyre',
    card: { x: 73.3326, y: 24, rotation: 5.74332 },
  },
  ember: {
    name: 'Ember',
    creators: ['Taimoor Aleem', 'George Farag', 'Rita Zhang', 'Yves Donato'],
    description: 'Ember is a firefighting prototype with AR navigation and object detection for smoke-filled spaces. Its command dashboard streams the responder’s camera view and displays biometric data to help commanders follow conditions inside.',
    source: 'https://devpost.com/software/ember-xwdyzl',
    card: { x: 23, y: 47.957, rotation: -3.4804 },
  },
} satisfies Record<string, FeaturedProject>;
