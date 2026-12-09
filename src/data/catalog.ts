export type ProductCategory = 'Nuts' | 'Dates & Figs' | 'Gift Boxes';

export interface PackOption {
  size: string;
  priceInr: number;
  weightGrams: number;
}

export interface DryFruitProduct {
  id: string;
  name: string;
  subtitle: string;
  category: ProductCategory;
  origin: string;
  harvestBatch: string;
  description: string;
  tastingNotes: string;
  nutritionPer100g: {
    energy: string;
    protein: string;
    healthyFats: string;
    fiber: string;
  };
  imageUrl: string;
  featured: boolean;
  inStock: boolean;
  stockUnits: number;
  packs: PackOption[];
}

export const FREE_SHIPPING_THRESHOLD_INR = 2500;
export const FLAT_SHIPPING_FEE_INR = 120;
export const TAX_RATE = 0.05;

export function formatInr(amount: number): string {
  const rounded = roundCurrency(amount);
  const hasDecimals = Math.abs(rounded - Math.trunc(rounded)) > 0.001;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(rounded);
}

export const CATALOG_PRODUCTS: DryFruitProduct[] = [
  {
    id: 'kashmiri-mamra-almonds',
    name: 'Kashmiri Mamra Almonds',
    subtitle: 'Sun-dried heirloom kernels',
    category: 'Nuts',
    origin: 'Pampore, Kashmir',
    harvestBatch: 'Autumn Harvest',
    description:
      'Cultivated without chemical irrigation in high-altitude Kashmiri orchards. Mamra almonds retain over 45% natural almond oil, delivering an unmistakable crunch and sweet marzipan finish.',
    tastingNotes: 'Creamy almond milk, toasted honey, crisp snap',
    nutritionPer100g: {
      energy: '612 kcal',
      protein: '21.4 g',
      healthyFats: '52.8 g',
      fiber: '11.8 g',
    },
    imageUrl: '/src/assets/images/product_mamra_almonds_1796826718680.jpg',
    featured: true,
    inStock: true,
    stockUnits: 64,
    packs: [
      { size: '250g', priceInr: 850, weightGrams: 250 },
      { size: '500g', priceInr: 1620, weightGrams: 500 },
      { size: '1kg', priceInr: 3100, weightGrams: 1000 },
    ],
  },
  {
    id: 'iranian-green-pistachios',
    name: 'Roasted Iranian Pistachios',
    subtitle: 'Slow-kilned in sea salt',
    category: 'Nuts',
    origin: 'Rafsanjan, Iran',
    harvestBatch: 'Early Pick',
    description:
      'Naturally sun-split long pistachio kernels small-batch roasted at low temperatures with a light dusting of mineral sea salt to preserve their vibrant emerald hue.',
    tastingNotes: 'Savory mineral brine, sweet green nut, buttery finish',
    nutritionPer100g: {
      energy: '568 kcal',
      protein: '20.6 g',
      healthyFats: '45.3 g',
      fiber: '10.3 g',
    },
    imageUrl: '/src/assets/images/product_iranian_pistachios_1796826717376.jpg',
    featured: true,
    inStock: true,
    stockUnits: 48,
    packs: [
      { size: '250g', priceInr: 790, weightGrams: 250 },
      { size: '500g', priceInr: 1490, weightGrams: 500 },
      { size: '1kg', priceInr: 2850, weightGrams: 1000 },
    ],
  },
  {
    id: 'royal-medjool-dates',
    name: 'Royal Medjool Dates',
    subtitle: 'Plump single-estate fruit',
    category: 'Dates & Figs',
    origin: 'Jericho Valley',
    harvestBatch: 'Prime Selection',
    description:
      'Hand-harvested at peak ripeness and cured on the palm. These jumbo-grade Medjool dates feature silky amber skin and soft, caramel-like flesh with zero added syrup.',
    tastingNotes: 'Dark caramel, brown sugar, warm cinnamon',
    nutritionPer100g: {
      energy: '277 kcal',
      protein: '1.8 g',
      healthyFats: '0.2 g',
      fiber: '6.7 g',
    },
    imageUrl: '/src/assets/images/product_medjool_dates_1796826718704.jpg',
    featured: true,
    inStock: true,
    stockUnits: 82,
    packs: [
      { size: '250g', priceInr: 650, weightGrams: 250 },
      { size: '500g', priceInr: 1220, weightGrams: 500 },
      { size: '1kg', priceInr: 2300, weightGrams: 1000 },
    ],
  },
  {
    id: 'jumbo-w180-cashews',
    name: 'Jumbo W180 Goa Cashews',
    subtitle: 'King-grade whole kernels',
    category: 'Nuts',
    origin: 'Konkan Coast, Goa',
    harvestBatch: 'Reserve Grade',
    description:
      'W180 is the largest export grade of whole cashew kernel. Air-dried and gently dry-toasted without oil for an ivory crunch and rich custard sweetness.',
    tastingNotes: 'Sweet cream, roasted brioche, clean finish',
    nutritionPer100g: {
      energy: '553 kcal',
      protein: '18.2 g',
      healthyFats: '43.8 g',
      fiber: '3.3 g',
    },
    imageUrl: '/src/assets/images/product_w180_cashews_1796826720222.jpg',
    featured: false,
    inStock: true,
    stockUnits: 53,
    packs: [
      { size: '250g', priceInr: 720, weightGrams: 250 },
      { size: '500g', priceInr: 1360, weightGrams: 500 },
      { size: '1kg', priceInr: 2590, weightGrams: 1000 },
    ],
  },
  {
    id: 'heritage-walnut-gift-box',
    name: 'The Heritage Walnut Gift Box',
    subtitle: 'Six-compartment walnut chest',
    category: 'Gift Boxes',
    origin: 'Curated Reserve',
    harvestBatch: 'Limited Edition',
    description:
      'Handcrafted solid walnut keepsake box with brass hinges, packed with Mamra almonds, Iranian pistachios, W180 cashews, Kashmiri walnut halves, Afghan golden figs, and wild berries.',
    tastingNotes: 'Complete tasting flight across six single-origin harvests',
    nutritionPer100g: {
      energy: '520 kcal',
      protein: '16.5 g',
      healthyFats: '38.0 g',
      fiber: '8.4 g',
    },
    imageUrl: '/src/assets/images/product_luxury_hamper_1796826719280.jpg',
    featured: false,
    inStock: true,
    stockUnits: 22,
    packs: [
      { size: '750g Box', priceInr: 2850, weightGrams: 750 },
      { size: '1.5kg Grand Box', priceInr: 5200, weightGrams: 1500 },
    ],
  },
];

export interface CartQuoteItemInput {
  productId: string;
  packSize: string;
  quantity: number;
}

export interface PricedOrderItem {
  productId: string;
  name: string;
  packSize: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface OrderQuote {
  items: PricedOrderItem[];
  subtotal: number;
  shippingFee: number;
  tax: number;
  total: number;
  currency: 'INR';
}

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function computeOrderQuote(
  rawItems: CartQuoteItemInput[],
  productList: DryFruitProduct[] = CATALOG_PRODUCTS,
): OrderQuote {
  if (!Array.isArray(rawItems) || rawItems.length === 0 || rawItems.length > 30) {
    throw new Error('Cart must contain between 1 and 30 line items.');
  }

  const productMap = new Map(productList.map((p) => [p.id, p]));
  const items: PricedOrderItem[] = [];

  for (const entry of rawItems) {
    if (
      !entry ||
      typeof entry.productId !== 'string' ||
      typeof entry.packSize !== 'string' ||
      typeof entry.quantity !== 'number' ||
      !Number.isInteger(entry.quantity) ||
      entry.quantity < 1 ||
      entry.quantity > 50
    ) {
      throw new Error('Invalid cart item payload.');
    }

    const product = productMap.get(entry.productId);
    if (!product) {
      throw new Error(`Unknown product: ${entry.productId}`);
    }
    if (!product.inStock) {
      throw new Error(`${product.name} is currently out of stock.`);
    }

    const pack = product.packs.find((p) => p.size === entry.packSize);
    if (!pack) {
      throw new Error(`Invalid pack size "${entry.packSize}" for ${product.name}.`);
    }

    const lineTotal = roundCurrency(pack.priceInr * entry.quantity);
    items.push({
      productId: product.id,
      name: product.name,
      packSize: pack.size,
      unitPrice: pack.priceInr,
      quantity: entry.quantity,
      lineTotal,
    });
  }

  const subtotal = roundCurrency(items.reduce((acc, item) => acc + item.lineTotal, 0));
  const shippingFee = subtotal >= FREE_SHIPPING_THRESHOLD_INR ? 0 : FLAT_SHIPPING_FEE_INR;
  const tax = Math.round(subtotal * TAX_RATE);
  const total = roundCurrency(subtotal + shippingFee + tax);

  return {
    items,
    subtotal,
    shippingFee,
    tax,
    total,
    currency: 'INR',
  };
}
