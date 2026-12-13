import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { AdminOnly } from '../common/decorators/admin-only.decorator';
import { ParseIdPipe } from '../common/pipes/parse-id.pipe';
import { SchemaValidationPipe } from '../common/pipes/schema-validation.pipe';
import { trace } from '../common/request-context';
import { OrdersService } from './orders.service';
import { CreateOrderDto, createOrderSchema, orderQuerySchema, trackOrderSchema } from './orders.schemas';

@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  // GET /orders?email=&status=   (staff only)
  @Get()
  @AdminOnly()
  findAll(@Query(new SchemaValidationPipe(orderQuerySchema, 'order filters')) query: { email?: string; status?: string }) {
    trace('controller', 'OrdersController.findAll');
    return this.ordersService.findAll(query);
  }

  // GET /orders/track/VOID-12345?email=you@example.com   (public, needs both)
  @Get('track/:orderNumber')
  track(
    @Param('orderNumber') orderNumber: string,
    @Query(new SchemaValidationPipe(trackOrderSchema, 'tracking lookup')) query: { email: string },
  ) {
    trace('controller', 'OrdersController.track');
    return this.ordersService.track(orderNumber, query.email);
  }

  // GET /orders/:id   (staff only)
  @Get(':id')
  @AdminOnly()
  findOne(@Param('id', ParseIdPipe) id: number) {
    trace('controller', 'OrdersController.findOne');
    return this.ordersService.findOne(id);
  }

  // POST /orders   (public checkout)
  @Post()
  @HttpCode(201)
  create(@Body(new SchemaValidationPipe(createOrderSchema, 'order')) dto: CreateOrderDto) {
    trace('controller', 'OrdersController.create');
    return this.ordersService.create(dto);
  }
}
