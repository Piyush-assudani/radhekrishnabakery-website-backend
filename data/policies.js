// Default legal pages. {{tokens}} are filled from Settings at request time.
// These are sensible starting templates for an Indian home-delivery bakery — have them reviewed by a lawyer before relying on them.
export const DEFAULT_POLICIES = [
  {
    slug: 'terms-and-conditions',
    title: 'Terms & Conditions',
    summary: 'The rules for using our website and placing orders.',
    body: `These Terms & Conditions govern your use of the {{businessName}} website and any order you place with us. By browsing the site or placing an order you agree to them.

## 1. About us
{{businessName}} is a bakery located at {{address}}. You can reach us on {{phone}} or {{email}}. FSSAI licence no.: {{fssai}}.

## 2. Orders
- All orders are placed through this website, by phone or on WhatsApp, and are confirmed only after our team accepts them.
- We may decline or cancel an order if an item is unavailable, the delivery address is outside our service area, or we cannot reach you on the phone number provided.
- Please give a correct name, phone number and address. We are not responsible for failed delivery caused by incorrect details.

## 3. Prices and payment
- All prices are in Indian Rupees (INR) and include applicable taxes unless stated otherwise.
- **Payment is Cash on Delivery (COD) only.** You pay the order total in cash when your order is delivered or picked up. We do not accept online payments on this website.
- Prices and availability can change without notice. The price shown when you place the order is the price you pay.
- A delivery fee may apply to orders below the free-delivery amount shown at checkout.

## 4. Coupons and offers
- Coupon codes are valid only for the period and minimum order value stated, cannot be combined unless mentioned, and have no cash value.
- We may withdraw a coupon at any time and may refuse a coupon that is being misused.

## 5. Custom cakes
- Custom cake details (flavour, weight, message, design) are confirmed with you before baking. Decorations and colours may vary slightly from reference images because every cake is handmade.
- Custom cakes need advance notice. Please order at least 24 hours ahead (48 hours for large or themed cakes) and share your delivery date while ordering.

## 6. Food safety, ingredients and allergens
Our kitchen handles wheat, milk, nuts, soy and other common allergens. Although we label eggless products carefully, we cannot guarantee a product is free of traces of any allergen. See our [Food Safety & Allergen policy](/policy/food-safety-and-allergens).

## 7. Delivery and pickup
Delivery and pickup are governed by our [Shipping & Delivery policy](/policy/shipping-and-delivery).

## 8. Cancellations and refunds
Please read our [Cancellation & Refund policy](/policy/cancellation-and-refund).

## 9. Your conduct
You agree not to misuse the website, place fake or prank orders, attempt to disrupt the service, or copy our content, photographs or branding without written permission.

## 10. Intellectual property
All text, images, logos and designs on this website belong to {{businessName}} or are used with permission. You may share product links freely, but you may not reproduce our content for commercial use without consent.

## 11. Limitation of liability
To the extent permitted by law, our liability for any claim related to an order is limited to the value of that order. We are not liable for delays caused by events beyond our control such as weather, strikes, traffic or festival-day volumes.

## 12. Governing law
These terms are governed by the laws of India. Courts at {{city}} will have jurisdiction over any dispute.

## 13. Changes
We may update these terms from time to time. The updated version applies from the date it is published on this page.

## 14. Contact
Questions? Write to {{email}} or call {{phone}}.`,
  },
  {
    slug: 'privacy-policy',
    title: 'Privacy Policy',
    summary: 'What personal data we collect, why, and how we protect it.',
    body: `{{businessName}} respects your privacy. This policy explains what information we collect when you use our website or place an order, how we use it, and your choices. It is written to be consistent with the Information Technology Act, 2000 and the Digital Personal Data Protection Act, 2023.

## 1. Information we collect
- **Order details:** your name, phone number, delivery address, email (if you give it), items ordered, delivery date and notes.
- **Enquiry details:** the name, phone, email and message you send through our quote form.
- **Technical data:** basic information such as browser type and pages visited, used to keep the site working. We do not run advertising trackers.

## 2. How we use it
- To confirm, bake, deliver and support your order.
- To contact you about your order or enquiry by phone, SMS or WhatsApp.
- To maintain our customer records, for example to remember your address and preferences for faster repeat orders.
- To meet legal, tax and food-safety obligations.

We only send promotional messages if you have ordered from us or asked us to, and you can ask us to stop at any time.

## 3. Sharing
We do not sell your personal data. We share it only with people who need it to fulfil your order, such as our delivery staff, or when required by law.

## 4. Payments
Orders are Cash on Delivery. We never ask for or store your card, UPI or bank details on this website.

## 5. Storage and security
Your data is stored on secured servers and access is restricted to authorised staff through a password-protected admin panel. No system is perfectly secure, but we take reasonable steps to protect your data.

## 6. How long we keep it
We keep order records for as long as needed for accounting and legal purposes and customer records until you ask us to delete them.

## 7. Your rights
You may ask us to access, correct or delete your personal data, or withdraw consent for marketing messages, by contacting {{email}} or {{phone}}. We will respond within a reasonable time.

## 8. Cookies and local storage
This website uses your browser's local storage to remember the items in your basket. It does not use third-party advertising cookies.

## 9. Children
Our website is meant for adults. We do not knowingly collect data from children.

## 10. Changes
We may update this policy. The latest version will always be on this page.

## 11. Contact
{{businessName}}, {{address}}. Email: {{email}}. Phone: {{phone}}.`,
  },
  {
    slug: 'cancellation-and-refund',
    title: 'Cancellation & Refund Policy',
    summary: 'When you can cancel an order and what happens if something is wrong.',
    body: `We bake fresh, often to order, so cancellations and refunds work a little differently from packaged goods.

## 1. Cancelling an order
- **Regular items:** you can cancel free of charge until the order moves to "Baking". Call {{phone}} or message us on WhatsApp as soon as possible.
- **Custom cakes:** you can cancel free of charge within 2 hours of placing the order and at least 24 hours before the delivery time. After that, ingredients and decoration work have started and we may not be able to cancel.
- We may cancel an order if an item is unavailable or we cannot reach you. In that case you are not charged.

## 2. Payment and refunds
Because all orders are **Cash on Delivery**, you do not pay anything in advance. If an order is cancelled before delivery, there is nothing to refund. If you have paid in cash on delivery and are entitled to a refund under this policy, we will refund the amount in cash or by a mutually agreed method within 7 working days.

## 3. Wrong, damaged or unsatisfactory orders
If your order arrives damaged, incorrect or not as described:
- Tell us within 2 hours of delivery by phone or WhatsApp with a clear photo.
- After checking, we will offer a replacement, a redo of the item, or a refund of the affected item's price, whichever is suitable.

## 4. What we cannot refund
- Change of mind after a fresh or custom item has been baked or delivered.
- Minor variations in decoration, colour or shape of handmade cakes.
- Orders delayed because of wrong address, unreachable phone number or no one available to receive the order.
- Damage caused after delivery, including poor storage.

## 5. Contact
Email {{email}} or call {{phone}}.`,
  },
  {
    slug: 'shipping-and-delivery',
    title: 'Shipping & Delivery Policy',
    summary: 'Delivery areas, timings, fees and pickup.',
    body: `## 1. Where we deliver
We deliver locally from {{address}}. When you enter your address at checkout, our team checks it and will call you if it is outside our delivery area. We do not ship nationwide.

## 2. Delivery fee
A delivery fee of ₹{{deliveryFee}} applies to orders below ₹{{freeDeliveryMin}}. Delivery is free on orders of ₹{{freeDeliveryMin}} or more after discounts. Pickup from our shop is always free.

## 3. Timings
- Regular items are usually delivered the same day, subject to availability.
- Custom cakes are delivered on the date you choose, in an agreed time window. Please order in advance.
- Delivery time estimates are not guarantees. Traffic, weather, festival days and high order volume can cause delays; we will keep you informed.

## 4. Order tracking
You can follow your order with the "Track order" option on our website using your order number and phone number.

## 5. Receiving your order
- Someone must be available to receive the order and pay the amount in cash. Please keep the exact amount ready where possible.
- If we cannot reach you or no one is available, we will try to contact you; undelivered fresh items cannot be re-delivered free of charge and may be cancelled.
- Please inspect the cake box on delivery and tell the delivery person about any damage right away.

## 6. Pickup
Choose "Pickup from shop" at checkout. We will confirm the time slot. Please carry your order number.

## 7. Storing your cake
Keep cream cakes refrigerated and consume them within the timeframe shown on the product or told to you at delivery. Take cakes out of the fridge about 20 minutes before serving.

## 8. Contact
Call {{phone}} or email {{email}}.`,
  },
  {
    slug: 'cash-on-delivery-policy',
    title: 'Cash on Delivery (COD) Policy',
    summary: 'How paying cash on delivery works.',
    body: `{{businessName}} accepts **Cash on Delivery (COD) only**. We do not take online payments on this website.

## How it works
- Place your order on the website. You do not pay anything at that moment.
- Our team confirms the order, usually by phone or WhatsApp.
- Pay the total shown on your order, in cash, to the delivery person when the order is delivered (or at the shop for pickup).

## Good to know
- Please keep the exact change ready. Our delivery staff may not always carry change for large notes.
- The amount payable is shown at checkout and includes any delivery fee and coupon discount.
- We may call to confirm large, custom or bulk orders before baking, and may ask for an advance for very large orders. We will tell you before we do.
- Repeated refusal of COD orders may lead us to stop accepting COD orders from that phone number or address.
- You will receive a bill with your order on request.

## Questions
Call {{phone}} or email {{email}}.`,
  },
  {
    slug: 'food-safety-and-allergens',
    title: 'Food Safety & Allergen Information',
    summary: 'Ingredients, allergens, vegetarian and eggless information.',
    body: `## Our kitchen
{{businessName}} operates under FSSAI licence no. {{fssai}}. We follow food hygiene practices for ingredient storage, baking, packing and delivery.

## Vegetarian and eggless
- All products are vegetarian (green-dot).
- Products marked "Eggless" are made without eggs. Other items may contain eggs; check the product page.

## Allergens
Our products may contain or come into contact with: **gluten (wheat), milk and milk products, tree nuts, peanuts, soy, sesame and eggs.** Our kitchen is not allergen-free, so we cannot guarantee that any item is free from traces of these ingredients.

If you or someone you are ordering for has a food allergy, please tell us before ordering by calling {{phone}}. Do not rely on the website alone.

## Shelf life and storage
Freshly baked items are best on the day of delivery. Cream cakes should be refrigerated; breads and cookies should be kept in airtight containers. Follow the storage note given with your order.

## Feedback and complaints
If you have a food safety concern, contact us immediately at {{phone}} or {{email}} and keep the packaging and a photo of the product.`,
  },
]
