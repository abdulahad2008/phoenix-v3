-- 005: Products table — moves RAG product data from hardcoded mock-data to PostgreSQL
CREATE TABLE IF NOT EXISTS products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id UUID NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  price DECIMAL(12, 2),
  currency VARCHAR(5) DEFAULT 'UZS',
  in_stock BOOLEAN DEFAULT true,
  stock_count INTEGER DEFAULT 0,
  category VARCHAR(50),
  delivery_days INTEGER DEFAULT 2,
  delivery_regions TEXT[] DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_products_brand ON products(brand_id);
CREATE INDEX IF NOT EXISTS idx_products_name ON products USING gin(to_tsvector('simple', name || ' ' || COALESCE(description, '')));

-- Seed wolteruz products from mock data
INSERT INTO products (brand_id, name, description, price, currency, in_stock, stock_count, category, delivery_days, delivery_regions)
SELECT b.id, p.name, p.description, p.price, p.currency, p.in_stock, p.stock_count, p.category, p.delivery_days, p.delivery_regions::text[]
FROM brands b, (VALUES
  ('Erkaklar ko''ylagi (klassik oq)', '100% paxta, klassik fasonda, S-XXL o''lchamlar', 299000, 'UZS', true, 45, 'kiyim', 2, '{tashkent,samarkand,bukhara,fergana}'),
  ('Ayollar yozgi ko''ylagi', 'Yengil mato, gul naqshli, M-XL', 349000, 'UZS', true, 30, 'kiyim', 2, '{tashkent,samarkand,bukhara,fergana}'),
  ('Charm kamar (erkaklar)', 'Tabiiy teri, avtomatik qulf, qora rang', 189000, 'UZS', true, 60, 'aksessuar', 2, '{tashkent,samarkand,bukhara,fergana}'),
  ('Paxta futbolka (unisex)', 'Premium paxta, 5 xil rang, S-XXL', 149000, 'UZS', true, 120, 'kiyim', 1, '{tashkent,samarkand,bukhara,fergana,namangan}'),
  ('Ayollar sumkasi (katta)', 'Sun''iy teri, jigarrang, ichki cho''ntak bilan', 429000, 'UZS', true, 15, 'aksessuar', 3, '{tashkent,samarkand}'),
  ('Erkaklar jinsi shim (slim fit)', 'Elastik denim, ko''k rang, 28-36 o''lcham', 379000, 'UZS', true, 35, 'kiyim', 2, '{tashkent,samarkand,bukhara,fergana}'),
  ('Ipak ro''mol (ayollar)', '100% tabiiy ipak, an''anaviy naqsh, 90x90 sm', 259000, 'UZS', true, 25, 'aksessuar', 2, '{tashkent,samarkand,bukhara}'),
  ('Bolalar komplekti (3-7 yosh)', 'Futbolka + shorty, paxta, turli ranglar', 199000, 'UZS', false, 0, 'bolalar', 3, '{tashkent}'),
  ('Erkaklar sport kostyumi', 'Polyester-paxta aralashmasi, qora, M-XXL', 549000, 'UZS', true, 20, 'kiyim', 2, '{tashkent,samarkand,fergana}'),
  ('Qo''l soati (erkaklar klassik)', 'Zanglamaydigan po''lat, charm tasma, suvo''tkazmas', 899000, 'UZS', true, 10, 'aksessuar', 3, '{tashkent,samarkand}')
) AS p(name, description, price, currency, in_stock, stock_count, category, delivery_days, delivery_regions)
WHERE b.slug = 'wolteruz';
