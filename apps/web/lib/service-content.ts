// Extra words for the services people already find us for in Google. Plain facts
// and safety advice only: no prices, and no promise that a pro is free today.

export interface ServiceContent {
  /** The page heading, used before " in <city>". */
  heading: string;
  title: string;
  description: string;
  jobsTitle: string;
  jobs: Array<{ name: string; detail: string }>;
  tips: Array<{ question: string; answer: string }>;
}

/** The words on the page itself, for languages other than English. The title and description stay English for search. */
export type ServicePageWords = Pick<ServiceContent, "heading" | "jobsTitle" | "jobs" | "tips">;

export const SERVICE_CONTENT_ES: Record<string, ServicePageWords> = {
  "garage-doors": {
    heading: "Reparación de puertas de garaje",
    jobsTitle: "Trabajos de puertas de garaje que puede consultar",
    jobs: [
      { name: "Reparación del abridor de la puerta", detail: "El motor zumba pero la puerta no se mueve, o se detiene a medio camino." },
      { name: "Cambio del abridor", detail: "Instalación y configuración de un abridor, teclado o controles remotos nuevos." },
      { name: "Resortes rotos", detail: "La puerta se siente muy pesada o no sube, a menudo después de un golpe fuerte." },
      { name: "Cables y rodillos", detail: "Un cable flojo, un rodillo gastado o un chirrido al mover la puerta." },
      { name: "Puertas fuera del riel", detail: "La puerta queda torcida o se salió de su riel." },
      { name: "Sensores de seguridad", detail: "La puerta retrocede sola o no se cierra." },
    ],
    tips: [
      { question: "Mi puerta de garaje no se cierra. ¿Qué debo revisar primero?", answer: "Mire los dos sensores pequeños cerca del piso, a cada lado. Asegúrese de que nada estorbe, de que las lentes estén limpias y de que se miren de frente." },
      { question: "¿Puedo arreglar yo mismo un resorte roto?", answer: "No se recomienda. Los resortes están bajo mucha tensión y pueden causar lesiones graves. Deje la puerta como está y consulte a un profesional." },
      { question: "¿Qué ayuda a un profesional a dar un precio exacto?", answer: "Diga qué tan ancha es la puerta, la marca del abridor si la puede ver, qué pasa al presionar el botón, y agregue una foto." },
    ],
  },
  "appliance-repair": {
    heading: "Reparación de electrodomésticos",
    jobsTitle: "Trabajos de electrodomésticos que puede consultar",
    jobs: [
      { name: "Reparación de refrigerador", detail: "No enfría, gotea, hace ruido o la máquina de hielo no funciona." },
      { name: "Reparación de horno y estufa", detail: "No calienta, la temperatura es incorrecta o una hornilla no enciende." },
      { name: "Reparación de lavavajillas", detail: "No desagua, gotea o los platos salen sucios." },
      { name: "Reparación de lavadora", detail: "No gira ni desagua, vibra con fuerza o gotea." },
      { name: "Reparación de secadora", detail: "No calienta, tarda mucho en secar o golpea con fuerza." },
      { name: "Otros electrodomésticos de cocina y pequeños", detail: "Diga el aparato y el modelo; un profesional le dirá si puede encargarse." },
    ],
    tips: [
      { question: "¿Qué debo enviar con mi solicitud?", answer: "La marca y el número de modelo (normalmente en una etiqueta dentro de la puerta o en la parte de atrás), lo que está haciendo el aparato y una foto." },
      { question: "Mi refrigerador no enfría. ¿Qué puedo revisar?", answer: "Compruebe que tenga corriente, que no se haya cambiado la temperatura, que la puerta cierre por completo y que las rejillas interiores no estén bloqueadas." },
      { question: "Huelo gas en mi estufa. ¿Qué hago?", answer: "No espere una cotización. Salga de la casa, evite interruptores y llamas, y llame al 911 o a su compañía de gas desde afuera." },
    ],
  },
};

export const SERVICE_CONTENT: Record<string, ServiceContent> = {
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