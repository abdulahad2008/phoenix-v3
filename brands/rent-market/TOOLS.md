# Available Tools

## search_products
- endpoint: http://amt-rag:8087/api/search
- params: {query: string, brand_id: "rent-market", top_k: 5}
- Use for: finding products matching user query

## get_price
- endpoint: http://amt-rag:8087/api/price
- params: {product_id: string, brand_id: "rent-market"}
- Use for: getting exact price (NEVER guess prices)

## check_availability
- endpoint: http://amt-rag:8087/api/availability
- params: {product_id: string, brand_id: "rent-market"}
- Use for: checking if product is in stock

## check_delivery
- endpoint: http://amt-rag:8087/api/delivery
- params: {product_id: string, region: string, brand_id: "rent-market"}
- Use for: delivery time and cost info
