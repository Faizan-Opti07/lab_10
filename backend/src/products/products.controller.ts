import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { AdminOnly } from '../common/decorators/admin-only.decorator';
import { ParseIdPipe } from '../common/pipes/parse-id.pipe';
import { SchemaValidationPipe } from '../common/pipes/schema-validation.pipe';
import { trace } from '../common/request-context';
import { ProductsService } from './products.service';
import {
  CreateProductDto,
  ProductQueryDto,
  createProductSchema,
  productQuerySchema,
} from './products.schemas';

@Controller('products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  // GET /products?search=&category=&tag=&minPrice=&maxPrice=&inStock=&sort=
  @Get()
  findAll(@Query(new SchemaValidationPipe(productQuerySchema, 'product filters')) query: ProductQueryDto) {
    trace('controller', 'ProductsController.findAll');
    return this.productsService.findAll(query);
  }

  // GET /products/:id
  @Get(':id')
  findOne(@Param('id', ParseIdPipe) id: number) {
    trace('controller', 'ProductsController.findOne');
    return this.productsService.findOne(id);
  }

  // POST /products  (staff only: x-api-key)
  @Post()
  @AdminOnly()
  @HttpCode(201)
  create(@Body(new SchemaValidationPipe(createProductSchema, 'product')) dto: CreateProductDto) {
    trace('controller', 'ProductsController.create');
    return this.productsService.create(dto);
  }
}
