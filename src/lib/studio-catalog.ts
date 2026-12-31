export type Group = "pets" | "men" | "memorial";

export type Scene = {
  id: string;
  group: Group;
  name: string;
  blurb: string;
  photoTip: string;
  alt: string;
};

// Prototype display order. These IDs are independent of production generation styles.
export const scenes: Scene[] = [
  {
    id: "D1",
    group: "pets",
    name: "The Gallery",
    blurb: "That little fold in one ear. The reason you picked this photo.",
    photoTip: "Choose a clear photo with both ears in view.",
    alt: "Pet portrait against a warm, dark background",
  },
  {
    id: "D2",
    group: "pets",
    name: "The Royal",
    blurb: "Give the ruler of the living room a jacket worthy of the job.",
    photoTip: "Pick a front-facing photo that shows the neck and shoulders.",
    alt: "Orange tabby in a crown and red velvet robes",
  },
  {
    id: "D3",
    group: "pets",
    name: "The Scandinavian",
    blurb: "Soft light and a little breathing room for the face you know best.",
    photoTip: "Choose a photo where the fur stands out from the background.",
    alt: "Pet portrait against a light background",
  },
  {
    id: "D4",
    group: "pets",
    name: "Watercolor",
    blurb: "A soft wash of color around those bright, curious eyes.",
    photoTip: "Choose a sharp photo taken in daylight.",
    alt: "Watercolor-style pet portrait",
  },
  {
    id: "D5",
    group: "pets",
    name: "The Chef",
    blurb: "For the kitchen supervisor who never misses a meal.",
    photoTip: "Use a seated pose with the chest visible.",
    alt: "Dachshund in a white chef’s hat",
  },
  {
    id: "M1",
    group: "men",
    name: "The King",
    blurb: "For the man who still calls his favorite chair a throne.",
    photoTip: "Choose an eye-level photo with his hairline visible.",
    alt: "Man wearing a crown",
  },
  {
    id: "M2",
    group: "men",
    name: "The Angler",
    blurb: "For the one who taught you to cast before breakfast.",
    photoTip: "Choose a photo where you can see his eyes clearly.",
    alt: "Man fishing by a lake",
  },
  {
    id: "M3",
    group: "men",
    name: "First Tee",
    blurb: "For the guy who always saves you a spot in his foursome.",
    photoTip: "Choose a relaxed portrait with even light across his face.",
    alt: "Man on a golf course",
  },
  {
    id: "M4",
    group: "men",
    name: "Backyard Pitmaster",
    blurb: "For the man who takes his time over a smoky backyard grill.",
    photoTip: "Pick a candid photo with his whole face in view.",
    alt: "Man beside a backyard grill",
  },
  {
    id: "M5",
    group: "men",
    name: "The Captain",
    blurb: "Bring a little of his favorite day on the water back home.",
    photoTip: "Choose a photo with his eyes visible through any glasses.",
    alt: "Silver-haired captain in front of sailboats",
  },
  {
    id: "C1",
    group: "memorial",
    name: "Golden Meadow",
    blurb: "A quiet patch of sunlight, like a favorite spot outdoors.",
    photoTip: "Choose a photo that shows their natural posture.",
    alt: "Pet in a sunlit meadow",
  },
  {
    id: "C2",
    group: "memorial",
    name: "Window Light",
    blurb: "Remember the way they settled into that familiar pool of light.",
    photoTip: "Choose the clearest photo you have, even if it’s an older one.",
    alt: "Pet in soft window light",
  },
  {
    id: "C3",
    group: "memorial",
    name: "Angel Wings",
    blurb: "A gentle pair of wings, if that image feels right to you.",
    photoTip: "Choose a photo with space around the shoulders.",
    alt: "Pet portrait with angel wings",
  },
  {
    id: "C4",
    group: "memorial",
    name: "Starlight Watch",
    blurb: "A still evening sky for a companion who loved the quiet hours.",
    photoTip: "Choose a well-lit photo, even for this evening scene.",
    alt: "Pet beneath a starry sky",
  },
  {
    id: "C5",
    group: "memorial",
    name: "Name & Dates",
    blurb: "Choose the name and dates you’d like to see below their portrait.",
    photoTip: "Choose a portrait with room below the chin.",
    alt: "Chocolate Lab in a warm brown memorial portrait",
  },
];
