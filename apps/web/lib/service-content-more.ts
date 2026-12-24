// Page text for the other services, the same plain kind as the garage-door and
// appliance pages: what people can ask about, safety advice, and what helps a pro
// give an accurate price. No prices, no times, and no promise that a pro is free today.

import type { ServiceContent } from "./service-content.ts";

export const MORE_SERVICE_CONTENT: Record<string, ServiceContent> = {
  plumbing: {
    heading: "Plumbing Services",
    title: "Plumbers in Akron, Ohio: Leaks, Drains & Water Heaters — FixIt",
    description:
      "Plumbers in Akron and Cuyahoga Falls, Ohio for leaks, clogged drains, toilets, faucets and water heaters. Describe the problem once and compare prices. Free to request.",
    jobsTitle: "Plumbing jobs you can ask about",
    jobs: [
      { name: "Leaks and dripping pipes", detail: "Water under a sink, a wet wall or ceiling, or a pipe that drips." },
      { name: "Clogged drains and toilets", detail: "A sink, tub or toilet that drains slowly or not at all." },
      { name: "Water heater problems", detail: "No hot water, a leaking tank, or water that is too hot or too cold." },
      { name: "Faucets, sinks and fixtures", detail: "A dripping faucet, or a new sink, shower or tub fitted." },
      { name: "Running or weak toilets", detail: "A toilet that keeps running, will not flush properly, or rocks." },
      { name: "Frozen or burst pipes", detail: "Pipes that froze in cold weather or have split." },
    ],
    tips: [
      { question: "A pipe has burst. What should I do first?", answer: "Turn off the main water valve, usually where the water line enters the house, then open a tap to drain the pipes. Move belongings away from the water and take photos before you clean up." },
      { question: "Should I use chemical drain cleaner on a clog?", answer: "It is better not to. These products can damage older pipes and are hazardous for the person who has to open the drain afterwards. A plunger is a safer first step." },
      { question: "What helps a pro give an accurate price?", answer: "Say where the problem is, how long it has been happening, what you can see, and add a photo of the pipe, fixture or water heater label." },
    ],
  },
  electrical: {
    heading: "Electrical Services",
    title: "Electricians in Akron, Ohio: Outlets, Panels & Lighting — FixIt",
    description:
      "Electricians in Akron and Cuyahoga Falls, Ohio for outlets, switches, lighting, panels and wiring. Describe the problem once and compare prices. Free to request.",
    jobsTitle: "Electrical jobs you can ask about",
    jobs: [
      { name: "Outlets and switches", detail: "One that does not work, feels warm, or sparks, or new ones fitted." },
      { name: "Lighting and ceiling fans", detail: "New light fittings, ceiling fans, or lights that flicker." },
      { name: "Breaker and panel problems", detail: "A breaker that keeps tripping, or an older panel that needs a look." },
      { name: "Power out in part of the home", detail: "A room or a few outlets with no power while the rest works." },
      { name: "Smoke and carbon monoxide alarms", detail: "Alarms fitted, replaced, or wired together." },
      { name: "EV chargers and extra circuits", detail: "A new circuit for a charger, a hot tub or a large appliance." },
    ],
    tips: [
      { question: "I smell burning or see sparks from an outlet. What now?", answer: "Switch off that circuit at the breaker if you can do so safely and keep away from it. If there is smoke or fire, leave the home and call 911." },
      { question: "My breaker keeps tripping. Is that dangerous?", answer: "A breaker trips to protect the wiring, so it should not be ignored. Unplug what was running on that circuit, reset once, and if it trips again ask a professional." },
      { question: "Can I work inside the electrical panel myself?", answer: "It is not advised. The panel stays live even when the main breaker is off in some parts. Leave it to a licensed electrician." },
    ],
  },
  hvac: {
    heading: "Heating & Air Conditioning (HVAC)",
    title: "Furnace & AC Repair in Akron, Ohio — FixIt",
    description:
      "Furnace and AC help in Akron and Cuyahoga Falls, Ohio: repairs, tune-ups and thermostats. Describe the problem once and compare prices. Free to request.",
    jobsTitle: "Heating and cooling jobs you can ask about",
    jobs: [
      { name: "Furnace not heating", detail: "No heat, weak heat, a furnace that will not start, or strange noises." },
      { name: "Air conditioner not cooling", detail: "Warm air from the vents, or a unit that will not turn on." },
      { name: "Seasonal tune-ups", detail: "A check before winter or summer to catch problems early." },
      { name: "Thermostat problems", detail: "A thermostat that is blank, wrong, or will not control the system." },
      { name: "New furnace or AC", detail: "A replacement or a new system fitted." },
      { name: "Vents, ducts and filters", detail: "Rooms that are too hot or cold, or airflow that feels weak." },
    ],
    tips: [
      { question: "My heat stopped working. What can I check first?", answer: "Check the thermostat is on heat and set above the room temperature, the batteries are fresh, the furnace switch and breaker are on, and the air filter is not clogged." },
      { question: "My carbon monoxide alarm is going off. What now?", answer: "Leave the home straight away, get everyone and any pets outside, and call 911. Do not go back in until it has been checked." },
      { question: "What helps a pro give an accurate price?", answer: "Say what kind of system you have, roughly how old it is, what it is doing, and add a photo of the label on the unit." },
    ],
  },
  roofing: {
    heading: "Roofing Services",
    title: "Roofers in Akron, Ohio: Leaks, Shingles & Storm Damage — FixIt",
    description:
      "Roofers in Akron and Cuyahoga Falls, Ohio for leaks, missing shingles, storm damage and gutters. Describe the problem once and compare prices. Free to request.",
    jobsTitle: "Roofing jobs you can ask about",
    jobs: [
      { name: "Roof leaks", detail: "A stain on the ceiling, dripping in the attic, or water after rain or snow melt." },
      { name: "Missing or damaged shingles", detail: "Shingles that are lifted, cracked, curled or blown off." },
      { name: "Storm and wind damage", detail: "Damage after a storm, from wind, hail or a fallen branch." },
      { name: "Gutters and downspouts", detail: "Gutters that sag, leak, overflow or pull away from the house." },
      { name: "Flashing and chimneys", detail: "Leaks around a chimney, vent or skylight." },
      { name: "Roof inspections and replacement", detail: "A check of an older roof, or a full replacement." },
    ],
    tips: [
      { question: "My roof is leaking. What should I do right now?", answer: "Put a bucket under the drip and move belongings out of the way. If you can do it safely from inside, take photos of the stain. Do not climb onto a wet or icy roof." },
      { question: "What should I do after storm damage?", answer: "Take photos from the ground, note the date, and keep any receipts for temporary repairs. These help if you make an insurance claim." },
      { question: "What helps a pro give an accurate price?", answer: "Say how old the roof is, what material it is (shingles, metal or flat), where the problem is, and add photos from the ground or inside." },
    ],
  },
  handyman: {
    heading: "Handyman Services",
    title: "Handyman Services in Akron, Ohio: Small Repairs & Odd Jobs — FixIt",
    description:
      "Handyman help in Akron and Cuyahoga Falls, Ohio for small repairs, mounting, assembly, painting touch-ups and odd jobs. Describe the job once and compare prices. Free to request.",
    jobsTitle: "Handyman jobs you can ask about",
    jobs: [
      { name: "Furniture assembly", detail: "Beds, shelves, desks and other flat-pack furniture put together." },
      { name: "Mounting and hanging", detail: "TVs, shelves, mirrors, curtain rods and pictures fixed to the wall." },
      { name: "Drywall and wall repair", detail: "Holes, cracks and dents patched and smoothed." },
      { name: "Doors and locks", detail: "A sticking door, a loose handle, or a lock that needs fixing." },
      { name: "Caulking and small fixes", detail: "Around tubs, sinks and windows, or a list of small jobs." },
      { name: "Painting touch-ups", detail: "A wall, a room or trim that needs a fresh coat." },
    ],
    tips: [
      { question: "What is a handyman job and what needs a specialist?", answer: "Small repairs and installations are usually fine. Gas, major electrical work and anything that opens up plumbing is better with a licensed plumber or electrician." },
      { question: "I have several small jobs. Should I list them together?", answer: "Yes. Write them as a short list in one request. Many pros will price a group of small jobs more sensibly than one at a time." },
      { question: "What helps a pro give an accurate price?", answer: "List each job, give sizes where you can (a wall width, a TV size), and add a photo of the space." },
    ],
  },
  cleaning: {
    heading: "House Cleaning",
    title: "House Cleaning in Akron, Ohio: Regular, Deep & Move-Out — FixIt",
    description:
      "House cleaning in Akron and Cuyahoga Falls, Ohio: regular cleaning, deep cleans, move-in and move-out cleaning. Describe what you need once and compare prices. Free to request.",
    jobsTitle: "Cleaning jobs you can ask about",
    jobs: [
      { name: "Regular house cleaning", detail: "A weekly, every-other-week or monthly clean." },
      { name: "Deep cleaning", detail: "A thorough one-time clean, including areas that are skipped day to day." },
      { name: "Move-in and move-out cleaning", detail: "An empty home cleaned for a new tenant or owner." },
      { name: "After-repair cleaning", detail: "Dust and mess cleared after building or renovation work." },
      { name: "Windows, ovens and fridges", detail: "A single job, or add-ons to a regular clean." },
      { name: "Rental turnovers", detail: "A clean between guests or tenants." },
    ],
    tips: [
      { question: "What should I tell a cleaner?", answer: "How many bedrooms and bathrooms, roughly how big the home is, whether you have pets, and how often you want it done." },
      { question: "What is the difference between a regular and a deep clean?", answer: "A regular clean keeps a tidy home tidy. A deep clean goes further, covering things like inside the oven, baseboards and behind items that are usually left in place." },
      { question: "Who provides the cleaning supplies?", answer: "Ask in your request. Some pros bring their own and some use yours. Mention any products you would rather they avoid." },
    ],
  },
  "pest-control": {
    heading: "Pest Control",
    title: "Pest Control in Akron, Ohio: Ants, Mice, Wasps & More — FixIt",
    description:
      "Pest control in Akron and Cuyahoga Falls, Ohio for ants, mice, wasps, cockroaches, spiders and more. Describe the problem once and compare prices. Free to request.",
    jobsTitle: "Pest problems you can ask about",
    jobs: [
      { name: "Ants and cockroaches", detail: "Trails in the kitchen, or insects seen at night." },
      { name: "Mice and rats", detail: "Droppings, scratching in the walls, or chewed food packets." },
      { name: "Wasps, hornets and bees", detail: "A nest on the house, in the attic, or in the ground." },
      { name: "Spiders and other insects", detail: "Webs, silverfish, beetles or other pests indoors." },
      { name: "Bed bugs and fleas", detail: "Bites, spotting on bedding, or pets scratching." },
      { name: "Wildlife in the attic or walls", detail: "Squirrels, raccoons or bats that have found a way in." },
    ],
    tips: [
      { question: "I found a wasp nest. Should I knock it down?", answer: "It is better not to. Disturbed wasps can sting many times. Keep people and pets away and ask a professional, especially for a nest high up or near a door." },
      { question: "What can I do while waiting for a pro?", answer: "Store food in sealed containers, wipe up crumbs and spills, fix leaks, and note where you see the pests." },
      { question: "What helps a pro give an accurate price?", answer: "Say what you are seeing, where and how long it has been going on, and add a clear photo of the pest or the damage if you can." },
    ],
  },
  landscaping: {
    heading: "Landscaping & Lawn Care",
    title: "Landscaping & Lawn Care in Akron, Ohio — FixIt",
    description:
      "Landscaping and lawn care in Akron and Cuyahoga Falls, Ohio: mowing, trimming, mulch, yard clean-ups and tree work. Describe the job once and compare prices. Free to request.",
    jobsTitle: "Yard jobs you can ask about",
    jobs: [
      { name: "Lawn mowing and edging", detail: "A weekly or every-other-week cut, or a one-time cut for an overgrown lawn." },
      { name: "Trimming and tree work", detail: "Hedges, shrubs and small trees cut back or removed." },
      { name: "Mulch and garden beds", detail: "Beds cleaned, edged and mulched, or new planting." },
      { name: "Yard clean-ups", detail: "Leaves, branches and garden waste cleared." },
      { name: "Lawn care", detail: "Seeding, aeration, fertilizing and weed control." },
      { name: "Patios, paths and retaining walls", detail: "Hard surfaces or walls built or repaired." },
    ],
    tips: [
      { question: "What should I tell a landscaper?", answer: "How big the yard is, what you want done, how often, and where any gates or tight spots are. A photo or a rough sketch helps." },
      { question: "I have a tree near power lines. Can I cut it myself?", answer: "No. Stay well away from anything near a power line and call the utility company or a professional who is trained for it." },
      { question: "Is mulch worth doing?", answer: "A layer of mulch helps keep weeds down and soil moist. Keep it away from the stems and the house wall." },
    ],
  },
  "snow-removal": {
    heading: "Snow Removal",
    title: "Snow Removal in Akron, Ohio: Driveways, Walks & Steps — FixIt",
    description:
      "Snow removal in Akron and Cuyahoga Falls, Ohio for driveways, walkways and steps, by the storm or for the season. Describe the job once and compare prices. Free to request.",
    jobsTitle: "Snow jobs you can ask about",
    jobs: [
      { name: "Driveway plowing or shoveling", detail: "Your driveway cleared after a snowfall." },
      { name: "Walks, steps and entrances", detail: "Paths and steps cleared so people can get in and out safely." },
      { name: "Salting and ice control", detail: "Ice treated on steps, paths and driveways." },
      { name: "Per-storm or seasonal service", detail: "A visit after each storm, or a plan for the whole winter." },
      { name: "Rental and shared properties", detail: "Cleared for tenants or visitors, including shared entrances." },
      { name: "Ice and snow on roofs and gutters", detail: "A pro to look at heavy snow or ice dams." },
    ],
    tips: [
      { question: "What should I tell a snow removal pro?", answer: "The size of the driveway, any steps or paths you want cleared, where snow can be piled, and whether you want it done after each storm or all season." },
      { question: "Is shoveling heavy snow risky?", answer: "It is hard work and can strain your back or heart. Push the snow rather than lift it, take breaks, and ask a pro if you have any health concern." },
      { question: "How do I make icy steps safer right now?", answer: "Spread salt or sand on the steps and path, and use a handrail. If you cannot clear them safely, ask for help." },
    ],
  },
};
