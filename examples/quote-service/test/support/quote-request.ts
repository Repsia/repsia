export const validQuoteRequest = {
  customer: { name: "Ada Example", email: "ada@example.com", phone: "+1-202-555-0143" },
  payment: { cardNumber: "0000001234567897" },
  destination: { countryCode: "CA", postalCode: "H2Y 1C6" },
  items: [
    { sku: "CABLE-USB", quantity: 10 },
    { sku: "WIDGET-L", quantity: 2 },
  ],
};
