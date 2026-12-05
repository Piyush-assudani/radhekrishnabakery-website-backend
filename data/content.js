// Editorial content shared by the website, the server-side SEO pre-render and llms.txt.
export const buildFaq = (s) => [
  {
    q: 'Do you accept online payment?',
    a: `No. We accept Cash on Delivery (COD) only. Place your order on the website, and pay in cash when it is delivered or when you pick it up.`,
  },
  {
    q: 'How do I place an order?',
    a: `Add items to your basket, choose home delivery or pickup, enter your name, phone number and address, and confirm the COD order. You can also order by phone ${s.phone} or on WhatsApp.`,
  },
  {
    q: 'How much is the delivery fee?',
    a: `Delivery is ₹${s.deliveryFee} for orders below ₹${s.freeDeliveryMin} and free on orders of ₹${s.freeDeliveryMin} or more. Pickup from our shop is always free.`,
  },
  {
    q: 'Can I get an eggless cake?',
    a: `Yes. All our cakes are available eggless, and every product page shows whether it is eggless. Our whole menu is vegetarian.`,
  },
  {
    q: 'How early should I order a custom cake?',
    a: `Please order at least 24 hours in advance, and 48 hours for large or themed cakes. Use our custom cake designer to choose the occasion, flavour, weight and message, and we will confirm the details with you.`,
  },
  {
    q: 'Can I track my order?',
    a: `Yes. Use "Track order" on our website with your order number and the phone number you used while ordering.`,
  },
  {
    q: 'Do you take bulk, wedding and corporate orders?',
    a: `Yes. Send us a quote request from the contact page with the quantity and date, and we will call you back with a quote.`,
  },
  {
    q: 'Can I cancel or change my order?',
    a: `You can cancel for free before baking starts; custom cakes can be cancelled within 2 hours of ordering. Please see our Cancellation & Refund policy or call ${s.phone}.`,
  },
  {
    q: 'I have a food allergy. Is it safe to order?',
    a: `Our kitchen handles gluten, milk, nuts, soy and eggs, so we cannot guarantee any item is allergen-free. Please call us before ordering and read our Food Safety & Allergen information.`,
  },
  {
    q: `Where is ${s.businessName}${s.city ? ` in ${s.city}` : ''}?`,
    a: `We are at ${s.address}. Call ${s.phone} if you need directions, or order online for home delivery.`,
  },
  {
    q: `Do you deliver cakes across ${s.city || 'the city'}?`,
    a: `Yes. We deliver within ${s.city || 'the city'} for ₹${s.deliveryFee} (free on orders of ₹${s.freeDeliveryMin} or more). For addresses outside ${s.city || 'the city'}, choose free pickup from our shop.`,
  },
  {
    q: 'Is the bakery pure vegetarian?',
    a: `Yes. ${s.businessName} is a 100% vegetarian kitchen, and every cake can be made eggless.`,
  },
  {
    q: 'What are your opening hours?',
    a: `Monday to Saturday ${s.weekdayOpenLabel} – ${s.weekdayCloseLabel}, Sunday ${s.sundayOpenLabel} – ${s.sundayCloseLabel}.`,
  },
]

export const buildAbout = (s) => ({
  headline: `A small oven, a big family & Radhe Krishna’s blessings`,
  paragraphs: [
    `${s.businessName} began in ${s.foundedYear} as a tiny neighbourhood oven${s.city ? ` in ${s.city}` : ''} and has grown into the place families visit for birthdays, festivals and lazy Sunday breakfasts. We still knead by hand, taste every batch, and believe good food is a form of seva.`,
    `Our kitchen is 100% vegetarian. Our recipes blend classic European baking with the flavours we grew up with — kesar, elaichi, rasmalai and gulkand — and we offer eggless versions of every cake.`,
    `We take custom celebration cakes, bulk and corporate orders, and festival hampers. All orders are Cash on Delivery, so you only pay when your treats arrive.`,
  ],
  pillars: [
    { title: 'Authentic recipes', text: 'Traditional, home-style recipes made with fresh ingredients.' },
    { title: 'Baked with love', text: 'Every cake and cookie is made in small batches, every morning.' },
    { title: 'Pure vegetarian', text: 'A 100% veg kitchen with eggless options on every cake.' },
    { title: 'Honestly priced', text: 'Premium quality at fair prices, and pay only on delivery.' },
  ],
})
