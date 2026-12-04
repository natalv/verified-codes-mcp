/**
 * SAMPLE DATA. Every code in this file is invented for the prototype.
 *
 * Codes carry a DEMO- prefix so nobody mistakes them for live offers, and none
 * of this was copied from SimplyCodes or any other coupon site. The shape of
 * each record (discount, minimum order, exclusions, first-order flag, evidence,
 * last-verified time) is what a real verification engine would return.
 *
 * To go live, replace SampleCodeProvider in ../provider.ts. Nothing else changes.
 */
import type { Store, Code, Discount, CodeStatus } from "../types";

type CodeInput = {
  code: string;
  title: string;
  discount: Discount;
  status?: CodeStatus;
  min?: number;
  excl?: string[];
  newOnly?: boolean;
  /** [cart tests run, cart tests passed, community confirmations] */
  ev: [number, number, number];
  verified: string;
  expires?: string;
  failure?: string;
};

const pct = (value: number, cap?: number): Discount => ({ type: "percent", value, ...(cap ? { max_savings: cap } : {}) });
const off = (value: number): Discount => ({ type: "fixed", value });
const ship = (): Discount => ({ type: "free_shipping", value: 0 });

function c(i: CodeInput): Code {
  return {
    code: i.code,
    title: i.title,
    discount: i.discount,
    status: i.status ?? "verified",
    min_order: i.min ?? 0,
    exclusions: i.excl ?? [],
    new_customers_only: i.newOnly ?? false,
    evidence: {
      cart_tests: i.ev[0],
      cart_tests_passed: i.ev[1],
      community_confirmations: i.ev[2],
    },
    last_verified: i.verified,
    expires: i.expires ?? null,
    failure_reason: i.failure ?? null,
  };
}

const s = (id: string, name: string, domain: string, category: string, aliases: string[], codes: Code[]): Store => ({
  id, name, domain, category, aliases, codes,
});

export const STORES: Store[] = [
  s("nike", "Nike", "nike.com", "Apparel & Footwear", ["nike store", "nike.com"], [
    c({ code: "DEMO-RUN20", title: "20% off full-price running shoes", discount: pct(20), min: 100, excl: ["Sale items", "Jordan releases", "Gift cards"], ev: [42, 39, 118], verified: "2026-12-03T14:10:00Z", expires: "2026-12-31" }),
    c({ code: "DEMO-WELCOME10", title: "10% off your first order", discount: pct(10), newOnly: true, excl: ["Gift cards"], ev: [35, 34, 96], verified: "2026-12-03T09:02:00Z" }),
    c({ code: "DEMO-SHIPFREE", title: "Free standard shipping", discount: ship(), min: 50, ev: [28, 26, 61], verified: "2026-12-02T21:40:00Z" }),
    c({ code: "DEMO-CYBER40", title: "40% off sitewide", discount: pct(40), status: "failed", ev: [31, 0, 2], verified: "2026-12-03T11:15:00Z", failure: "Promotion ended on 2026-12-01. Rejected in 31 of 31 cart tests since." }),
  ]),
  s("adidas", "Adidas", "adidas.com", "Apparel & Footwear", ["adidas.com", "addidas"], [
    c({ code: "DEMO-STRIPES15", title: "15% off orders over $75", discount: pct(15), min: 75, excl: ["Yeezy", "Collaborations"], ev: [30, 27, 74], verified: "2026-12-03T13:25:00Z" }),
    c({ code: "DEMO-ADICLUB25", title: "25% off for new members", discount: pct(25, 60), newOnly: true, excl: ["Sale items"], ev: [22, 21, 58], verified: "2026-12-02T18:00:00Z" }),
    c({ code: "DEMO-OUTLET30", title: "30% off outlet", discount: pct(30), status: "unverified", ev: [3, 1, 4], verified: "2026-11-29T10:00:00Z" }),
  ]),
  s("target", "Target", "target.com", "General Merchandise", ["target.com", "tgt"], [
    c({ code: "DEMO-CIRCLE5", title: "$5 off a $40 order", discount: off(5), min: 40, excl: ["Alcohol", "Gift cards", "Prescriptions"], ev: [48, 45, 133], verified: "2026-12-03T15:30:00Z" }),
    c({ code: "DEMO-HOME20", title: "20% off home decor", discount: pct(20), min: 60, excl: ["Clearance", "Appliances"], ev: [19, 17, 40], verified: "2026-12-02T12:45:00Z" }),
    c({ code: "DEMO-TOYS50", title: "50% off toys", discount: pct(50), status: "failed", ev: [26, 0, 0], verified: "2026-12-03T08:00:00Z", failure: "Code not recognised at checkout in any test. No public source found." }),
  ]),
  s("bestbuy", "Best Buy", "bestbuy.com", "Electronics", ["best buy", "bestbuy.com", "bby"], [
    c({ code: "DEMO-TECH25", title: "$25 off orders over $250", discount: off(25), min: 250, excl: ["Apple products", "Game consoles", "Open-box items"], ev: [33, 30, 67], verified: "2026-12-03T10:50:00Z" }),
    c({ code: "DEMO-AUDIO10", title: "10% off headphones and speakers", discount: pct(10, 50), excl: ["Apple products", "Bose"], ev: [18, 16, 29], verified: "2026-12-01T19:20:00Z" }),
  ]),
  s("sephora", "Sephora", "sephora.com", "Beauty", ["sephora.com"], [
    c({ code: "DEMO-GLOW15", title: "15% off for Beauty Insider members", discount: pct(15), excl: ["The Ordinary", "Dyson", "Gift cards"], ev: [40, 38, 152], verified: "2026-12-03T16:05:00Z", expires: "2026-12-10" }),
    c({ code: "DEMO-FREESHIP", title: "Free shipping, no minimum", discount: ship(), ev: [25, 24, 88], verified: "2026-12-03T07:35:00Z" }),
    c({ code: "DEMO-MINIS", title: "$10 off minis sets over $50", discount: off(10), min: 50, excl: ["Fragrance"], status: "unverified", ev: [2, 1, 3], verified: "2026-11-30T14:00:00Z" }),
  ]),
  s("ulta", "Ulta Beauty", "ulta.com", "Beauty", ["ulta", "ulta.com"], [
    c({ code: "DEMO-ULTA20", title: "20% off one qualifying item", discount: pct(20, 40), excl: ["Prestige brands", "Salon services", "Dyson"], ev: [37, 33, 109], verified: "2026-12-03T12:15:00Z" }),
    c({ code: "DEMO-HAIR5", title: "$5 off hair care over $30", discount: off(5), min: 30, ev: [16, 15, 31], verified: "2026-12-02T09:10:00Z" }),
  ]),
  s("doordash", "DoorDash", "doordash.com", "Food Delivery", ["door dash", "doordash.com"], [
    c({ code: "DEMO-FIRST15", title: "$15 off your first order", discount: off(15), min: 20, newOnly: true, excl: ["Alcohol"], ev: [44, 41, 127], verified: "2026-12-03T17:00:00Z" }),
    c({ code: "DEMO-LUNCH5", title: "$5 off lunch orders over $25", discount: off(5), min: 25, excl: ["Alcohol", "Grocery orders"], ev: [20, 17, 36], verified: "2026-12-02T20:30:00Z" }),
    c({ code: "DEMO-DASH50", title: "50% off any order", discount: pct(50), status: "failed", ev: [29, 0, 1], verified: "2026-12-03T06:45:00Z", failure: "Single-use account code. Rejected in every test on other accounts." }),
  ]),
  s("ubereats", "Uber Eats", "ubereats.com", "Food Delivery", ["uber eats", "ubereats.com"], [
    c({ code: "DEMO-EATS20", title: "$20 off your first order over $25", discount: off(20), min: 25, newOnly: true, ev: [38, 35, 101], verified: "2026-12-03T13:50:00Z" }),
    c({ code: "DEMO-GROCERY10", title: "$10 off grocery orders over $50", discount: off(10), min: 50, excl: ["Alcohol"], ev: [14, 12, 22], verified: "2026-12-01T16:00:00Z" }),
  ]),
  s("expedia", "Expedia", "expedia.com", "Travel", ["expedia.com"], [
    c({ code: "DEMO-STAY8", title: "8% off select hotels", discount: pct(8, 100), min: 200, excl: ["Flights", "Car rentals", "Package bookings"], ev: [27, 23, 44], verified: "2026-12-03T11:40:00Z" }),
    c({ code: "DEMO-APP10", title: "10% off hotels booked in the app", discount: pct(10, 75), excl: ["Flights", "Web bookings"], ev: [15, 13, 19], verified: "2026-12-02T08:25:00Z" }),
  ]),
  s("booking", "Booking.com", "booking.com", "Travel", ["booking", "booking com"], [
    c({ code: "DEMO-GENIUS10", title: "10% off participating stays", discount: pct(10), excl: ["Flights", "Non-participating properties"], ev: [24, 20, 37], verified: "2026-12-03T09:55:00Z" }),
    c({ code: "DEMO-TRIP25", title: "$25 off stays over $300", discount: off(25), min: 300, status: "unverified", ev: [4, 2, 2], verified: "2026-11-28T12:00:00Z" }),
  ]),
  s("wayfair", "Wayfair", "wayfair.com", "Home & Furniture", ["wayfair.com", "way fair"], [
    c({ code: "DEMO-NEST10", title: "10% off your first order", discount: pct(10, 100), newOnly: true, excl: ["Clearance", "Open-box items"], ev: [36, 34, 92], verified: "2026-12-03T14:45:00Z" }),
    c({ code: "DEMO-RUGS40", title: "$40 off rugs over $300", discount: off(40), min: 300, excl: ["Clearance"], ev: [17, 15, 26], verified: "2026-12-02T15:15:00Z" }),
  ]),
  s("chewy", "Chewy", "chewy.com", "Pets", ["chewy.com"], [
    c({ code: "DEMO-PAWS20", title: "$20 off your first order over $49", discount: off(20), min: 49, newOnly: true, excl: ["Prescription items", "Gift cards"], ev: [41, 40, 140], verified: "2026-12-03T15:55:00Z" }),
    c({ code: "DEMO-TREATS15", title: "15% off treats and chews", discount: pct(15), min: 25, excl: ["Prescription items"], ev: [21, 19, 48], verified: "2026-12-02T22:05:00Z" }),
  ]),
  s("etsy", "Etsy", "etsy.com", "Marketplace", ["etsy.com"], [
    c({ code: "DEMO-HANDMADE5", title: "$5 off orders over $30", discount: off(5), min: 30, excl: ["Shops that opt out of sitewide offers"], ev: [23, 19, 52], verified: "2026-12-03T08:40:00Z" }),
    c({ code: "DEMO-GIFT10", title: "10% off gifts", discount: pct(10), status: "failed", ev: [18, 0, 0], verified: "2026-12-02T10:00:00Z", failure: "Code belongs to a single shop, not the marketplace. Rejected sitewide." }),
  ]),
  s("homedepot", "The Home Depot", "homedepot.com", "Home Improvement", ["home depot", "homedepot.com"], [
    c({ code: "DEMO-BUILD25", title: "$25 off orders over $200", discount: off(25), min: 200, excl: ["Appliances", "Lumber", "Gift cards", "Installation services"], ev: [29, 25, 57], verified: "2026-12-03T10:20:00Z" }),
    c({ code: "DEMO-TOOLS10", title: "10% off hand tools", discount: pct(10), min: 50, excl: ["Power tools", "Milwaukee", "DeWalt"], ev: [13, 11, 18], verified: "2026-12-01T13:30:00Z" }),
  ]),
  s("lowes", "Lowe's", "lowes.com", "Home Improvement", ["lowes", "lowes.com", "lowe s"], [
    c({ code: "DEMO-PATIO20", title: "$20 off orders over $100", discount: off(20), min: 100, excl: ["Appliances", "Clearance", "Gift cards"], ev: [26, 23, 49], verified: "2026-12-03T12:35:00Z" }),
  ]),
  s("macys", "Macy's", "macys.com", "Department Store", ["macys", "macys.com", "macy s"], [
    c({ code: "DEMO-STAR30", title: "30% off select clothing and home", discount: pct(30), excl: ["Beauty", "Designer brands", "Deals of the Day", "Furniture"], ev: [45, 40, 144], verified: "2026-12-03T16:40:00Z", expires: "2026-12-07" }),
    c({ code: "DEMO-HELLO25", title: "25% off your first order", discount: pct(25, 80), newOnly: true, excl: ["Beauty", "Designer brands"], ev: [20, 18, 43], verified: "2026-12-02T11:50:00Z" }),
    c({ code: "DEMO-SHIP25", title: "Free shipping over $25", discount: ship(), min: 25, ev: [22, 22, 60], verified: "2026-12-02T19:05:00Z" }),
  ]),
  s("gap", "Gap", "gap.com", "Apparel & Footwear", ["gap.com", "the gap"], [
    c({ code: "DEMO-DENIM40", title: "40% off regular-price styles", discount: pct(40), excl: ["Sale items", "Cashmere", "Collaborations"], ev: [39, 36, 121], verified: "2026-12-03T13:05:00Z", expires: "2026-12-08" }),
    c({ code: "DEMO-EXTRA10", title: "Extra 10% off sale items", discount: pct(10), excl: ["Regular-price styles"], ev: [17, 15, 33], verified: "2026-12-02T14:20:00Z" }),
  ]),
  s("oldnavy", "Old Navy", "oldnavy.com", "Apparel & Footwear", ["old navy", "oldnavy.com"], [
    c({ code: "DEMO-NAVY35", title: "35% off your order", discount: pct(35), excl: ["Clearance", "Gift cards", "Today-only deals"], ev: [34, 31, 97], verified: "2026-12-03T11:00:00Z" }),
    c({ code: "DEMO-KIDS50", title: "50% off kids", discount: pct(50), status: "unverified", ev: [5, 2, 6], verified: "2026-11-30T09:30:00Z" }),
  ]),
  s("hm", "H&M", "hm.com", "Apparel & Footwear", ["h&m", "h and m", "hm.com", "h m"], [
    c({ code: "DEMO-MEMBER15", title: "15% off one order for members", discount: pct(15), excl: ["Gift cards", "Designer collaborations"], ev: [28, 26, 71], verified: "2026-12-03T09:30:00Z" }),
    c({ code: "DEMO-HMSHIP", title: "Free shipping over $40", discount: ship(), min: 40, ev: [19, 18, 41], verified: "2026-12-02T17:10:00Z" }),
  ]),
  s("samsung", "Samsung", "samsung.com", "Electronics", ["samsung.com", "samsung store"], [
    c({ code: "DEMO-GALAXY50", title: "$50 off orders over $500", discount: off(50), min: 500, excl: ["Newly launched phones", "Gift cards", "Trade-in credit"], ev: [25, 21, 38], verified: "2026-12-03T14:25:00Z" }),
    c({ code: "DEMO-SOUND10", title: "10% off audio accessories", discount: pct(10), excl: ["Phones", "TVs", "Appliances"], ev: [12, 11, 14], verified: "2026-12-01T10:40:00Z" }),
  ]),
  s("dell", "Dell", "dell.com", "Electronics", ["dell.com", "dell technologies"], [
    c({ code: "DEMO-LAPTOP100", title: "$100 off laptops over $999", discount: off(100), min: 999, excl: ["Alienware", "Monitors", "Clearance"], ev: [21, 18, 27], verified: "2026-12-03T10:05:00Z" }),
    c({ code: "DEMO-MONITOR12", title: "12% off monitors", discount: pct(12, 120), excl: ["Laptops", "Alienware"], ev: [15, 13, 16], verified: "2026-12-02T13:00:00Z" }),
  ]),
  s("hellofresh", "HelloFresh", "hellofresh.com", "Meal Kits", ["hello fresh", "hellofresh.com"], [
    c({ code: "DEMO-FRESH50", title: "50% off your first box", discount: pct(50, 60), newOnly: true, excl: ["Add-ons", "Shipping"], ev: [43, 42, 131], verified: "2026-12-03T15:10:00Z" }),
    c({ code: "DEMO-COMEBACK30", title: "30% off for returning customers", discount: pct(30), status: "unverified", ev: [6, 3, 5], verified: "2026-11-29T15:45:00Z" }),
  ]),
  // The next three stores have no verified code on purpose. They are what the
  // stop condition is for.
  s("instacart", "Instacart", "instacart.com", "Grocery Delivery", ["insta cart", "instacart.com"], [
    c({ code: "DEMO-CART10", title: "$10 off orders over $35", discount: off(10), min: 35, status: "unverified", ev: [4, 2, 3], verified: "2026-11-30T18:20:00Z" }),
    c({ code: "DEMO-FRESH25", title: "$25 off your first order", discount: off(25), newOnly: true, status: "failed", ev: [24, 0, 0], verified: "2026-12-03T07:15:00Z", failure: "Expired on 2026-11-15. Rejected in 24 of 24 cart tests since." }),
  ]),
  s("apple", "Apple", "apple.com", "Electronics", ["apple.com", "apple store"], []),
  s("costco", "Costco", "costco.com", "Warehouse Club", ["costco.com", "costco wholesale"], [
    c({ code: "DEMO-MEMBER20", title: "$20 off membership", discount: off(20), status: "failed", ev: [20, 0, 0], verified: "2026-12-02T08:00:00Z", failure: "Checkout has no promo code field for this offer. Rejected in every test." }),
  ]),
];
