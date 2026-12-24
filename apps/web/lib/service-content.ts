// Extra words for the services people already find us for in Google. Plain facts
// and safety advice only: no prices, and no promise that a pro is free today.

import { MORE_SERVICE_CONTENT } from "./service-content-more.ts";

export interface ServiceContent {
  /** The page heading, used before " in <city>". */
  heading: string;
  title: string;
  description: string;
  jobsTitle: string;
  jobs: Array<{ name: string; detail: string }>;
  tips: Array<{ question: string; answer: string }>;
}

const CORE_SERVICE_CONTENT: Record<string, ServiceContent> = {
  "garage-doors": {
    heading: "Garage Door Repair",
    title: "Garage Door Repair & Openers in Akron, Ohio — FixIt",
    description:
      "Garage door repair and opener help in Akron and Cuyahoga Falls, Ohio: springs, openers, cables, tracks and remotes. Describe the problem once and compare prices. Free to request.",
    jobsTitle: "Garage door jobs you can ask about",
    jobs: [
      { name: "Garage door opener repair", detail: "The motor hums but the door stays put, or it stops part way." },
      { name: "Opener replacement", detail: "A new opener, keypad or remotes fitted and set up." },
      { name: "Broken springs", detail: "The door feels very heavy or will not lift, often after a loud bang." },
      { name: "Cables and rollers", detail: "A loose cable, a worn roller, or grinding as the door moves." },
      { name: "Off-track doors", detail: "The door sits crooked or has jumped out of its track." },
      { name: "Safety sensors", detail: "The door reverses by itself or will not close." },
    ],
    tips: [
      { question: "My garage door will not close. What should I check first?", answer: "Look at the two small sensors near the floor on each side. Make sure nothing is in the way, the lenses are clean and they face each other." },
      { question: "Can I fix a broken spring myself?", answer: "It is not advised. Springs are under strong tension and can cause serious injury. Leave the door as it is and ask a professional." },
      { question: "What helps a pro give an accurate price?", answer: "Say how wide the door is, what the opener brand is if you can see it, what happens when you press the button, and add a photo." },
    ],
  },
  "appliance-repair": {
    heading: "Appliance Repair",
    title: "Appliance Repair in Akron, Ohio: Ovens, Fridges & More — FixIt",
    description:
      "Appliance repair in Akron and Cuyahoga Falls, Ohio: refrigerators, ovens, stoves, dishwashers, washers and dryers. Describe the problem once and compare prices. Free to request.",
    jobsTitle: "Appliance jobs you can ask about",
    jobs: [
      { name: "Refrigerator repair", detail: "Not cooling, leaking, noisy, or ice maker not working." },
      { name: "Oven and stove repair", detail: "Not heating, wrong temperature, or a burner that will not light." },
      { name: "Dishwasher repair", detail: "Not draining, leaking, or dishes coming out dirty." },
      { name: "Washer repair", detail: "Will not spin or drain, shakes hard, or leaks." },
      { name: "Dryer repair", detail: "No heat, long drying times, or loud thumping." },
      { name: "Other kitchen and small appliances", detail: "Name the appliance and model; a pro says whether they can take it on." },
    ],
    tips: [
      { question: "What should I send with my request?", answer: "The brand and model number (usually on a sticker inside the door or on the back), what it is doing, and a photo." },
      { question: "My refrigerator is not cooling. What can I check?", answer: "Check it has power, the temperature setting was not changed, the door closes fully and the vents inside are not blocked." },
      { question: "I smell gas from my stove. What now?", answer: "Do not wait for a quote. Leave the home, avoid switches and flames, and call 911 or your gas company from outside." },
    ],
  },
};

/** Every service with its own page text. The rest of the services are in their own file. */
export const SERVICE_CONTENT: Record<string, ServiceContent> = { ...CORE_SERVICE_CONTENT, ...MORE_SERVICE_CONTENT };