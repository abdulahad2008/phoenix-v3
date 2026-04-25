export interface Product {
  id: string;
  brandId: string;
  name: string;
  description: string;
  price: number;
  currency: string;
  inStock: boolean;
  stockCount: number;
  category: string;
  deliveryDays: number;
  deliveryRegions: string[];
}

const products: Product[] = [
  // wolteruz (Uzbekistan lifestyle brand — clothing, accessories, home)
  {
    id: "wz-1",
    brandId: "wolteruz",
    name: "Erkaklar ko'ylagi (klassik oq)",
    description: "100% paxta, klassik fasonda, S-XXL o'lchamlar",
    price: 299000,
    currency: "UZS",
    inStock: true,
    stockCount: 45,
    category: "kiyim",
    deliveryDays: 2,
    deliveryRegions: ["tashkent", "samarkand", "bukhara", "fergana"],
  },
  {
    id: "wz-2",
    brandId: "wolteruz",
    name: "Ayollar yozgi ko'ylagi",
    description: "Yengil mato, gul naqshli, M-XL",
    price: 349000,
    currency: "UZS",
    inStock: true,
    stockCount: 30,
    category: "kiyim",
    deliveryDays: 2,
    deliveryRegions: ["tashkent", "samarkand", "bukhara", "fergana"],
  },
  {
    id: "wz-3",
    brandId: "wolteruz",
    name: "Charm kamar (erkaklar)",
    description: "Tabiiy teri, avtomatik qulf, qora rang",
    price: 189000,
    currency: "UZS",
    inStock: true,
    stockCount: 60,
    category: "aksessuar",
    deliveryDays: 2,
    deliveryRegions: ["tashkent", "samarkand", "bukhara", "fergana"],
  },
  {
    id: "wz-4",
    brandId: "wolteruz",
    name: "Paxta futbolka (unisex)",
    description: "Premium paxta, 5 xil rang, S-XXL",
    price: 149000,
    currency: "UZS",
    inStock: true,
    stockCount: 120,
    category: "kiyim",
    deliveryDays: 1,
    deliveryRegions: ["tashkent", "samarkand", "bukhara", "fergana", "namangan"],
  },
  {
    id: "wz-5",
    brandId: "wolteruz",
    name: "Ayollar sumkasi (katta)",
    description: "Sun'iy teri, jigarrang, ichki cho'ntak bilan",
    price: 429000,
    currency: "UZS",
    inStock: true,
    stockCount: 15,
    category: "aksessuar",
    deliveryDays: 3,
    deliveryRegions: ["tashkent", "samarkand"],
  },
  {
    id: "wz-6",
    brandId: "wolteruz",
    name: "Erkaklar jinsi shim (slim fit)",
    description: "Elastik denim, ko'k rang, 28-36 o'lcham",
    price: 379000,
    currency: "UZS",
    inStock: true,
    stockCount: 35,
    category: "kiyim",
    deliveryDays: 2,
    deliveryRegions: ["tashkent", "samarkand", "bukhara", "fergana"],
  },
  {
    id: "wz-7",
    brandId: "wolteruz",
    name: "Ipak ro'mol (ayollar)",
    description: "100% tabiiy ipak, an'anaviy naqsh, 90x90 sm",
    price: 259000,
    currency: "UZS",
    inStock: true,
    stockCount: 25,
    category: "aksessuar",
    deliveryDays: 2,
    deliveryRegions: ["tashkent", "samarkand", "bukhara"],
  },
  {
    id: "wz-8",
    brandId: "wolteruz",
    name: "Bolalar komplekti (3-7 yosh)",
    description: "Futbolka + shorty, paxta, turli ranglar",
    price: 199000,
    currency: "UZS",
    inStock: false,
    stockCount: 0,
    category: "bolalar",
    deliveryDays: 3,
    deliveryRegions: ["tashkent"],
  },
  {
    id: "wz-9",
    brandId: "wolteruz",
    name: "Erkaklar sport kostyumi",
    description: "Polyester-paxta aralashmasi, qora, M-XXL",
    price: 549000,
    currency: "UZS",
    inStock: true,
    stockCount: 20,
    category: "kiyim",
    deliveryDays: 2,
    deliveryRegions: ["tashkent", "samarkand", "fergana"],
  },
  {
    id: "wz-10",
    brandId: "wolteruz",
    name: "Qo'l soati (erkaklar klassik)",
    description: "Zanglamaydigan po'lat, charm tasma, suvo'tkazmas",
    price: 899000,
    currency: "UZS",
    inStock: true,
    stockCount: 10,
    category: "aksessuar",
    deliveryDays: 3,
    deliveryRegions: ["tashkent", "samarkand"],
  },
];

export function getProducts(): Product[] {
  return products;
}
