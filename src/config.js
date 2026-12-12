// Same options as ai-art-box-generator/config.js and ai-art-box-firmware/labels.json
export const prompts = [
  [
    "People on a crowded subway",
    "Sunset over a city skyline",
    "Blimps flying over the desert at night",
    "Ice cream truck in a snowstorm",
    "People eating at a diner",
    "Lighthouse on a foggy cliff"
  ],
  [
    "vintage American travel brochure",
    "Afro-futuristic computer rendering",
    "French impressionist painting",
    "traditional Chinese painting",
    "space-age NASA poster",
    "film noir cinematography"
  ],
  [
    "reading a book",
    "washing dishes at a window",
    "gardening in their backyard",
    "picking apples from a tree",
    "petting a cat",
    "riding a bicycle"
  ]
];

export const labels = [
  [
    "CROWDED SUBWAY",
    "CITY SKYLINE SUNSET",
    "BLIMPS OVER DESERT",
    "ICE CREAM TRUCK",
    "PEOPLE AT A DINER",
    "FOGGY LIGHTHOUSE"
  ],
  [
    "AMERICAN VINTAGE",
    "AFRO-FUTURISTIC",
    "FRENCH IMPRESSIONIST",
    "TRADITIONAL CHINESE",
    "SPACE-AGE POSTER",
    "FILM NOIR"
  ],
  [
    "READING A BOOK",
    "WASHING DISHES",
    "GARDENING",
    "PICKING APPLES",
    "PETTING A CAT",
    "RIDING A BICYCLE"
  ]
];

export const dialNames = ["Scene", "Style", "Subject"];

// The three positions of the mode switch
export const models = [
  { id: "dall-e-3", name: "DALL·E 3", maker: "OpenAI" },
  { id: "nano-banana", name: "Nano Banana", maker: "Google" },
  { id: "nano-banana-3", name: "Nano Banana 3", maker: "Google" }
];

export const imageUrl = (model, [a, b, c]) =>
  `/images/${model}/${a}-${b}-${c}.webp`;
