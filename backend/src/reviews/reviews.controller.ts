import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { Schema, SchemaValidationPipe } from '../common/pipes/schema-validation.pipe';
import { trace } from '../common/request-context';
import { ReviewsService } from './reviews.service';

const reviewQuerySchema: Schema = {
  rating: { type: 'integer', coerce: true, min: 1, max: 5 },
  productId: { type: 'integer', coerce: true, min: 1 },
  search: { type: 'string', maxLength: 60 },
};

export const createReviewSchema: Schema = {
  rating: { type: 'integer', required: true, min: 1, max: 5 },
  comment: { type: 'string', required: true, minLength: 10, maxLength: 500 },
  author: { type: 'string', required: true, minLength: 2, maxLength: 40 },
  tag: { type: 'string', maxLength: 40 },
  productId: { type: 'integer', min: 1 },
};

@Controller('reviews')
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  // GET /reviews?rating=5&productId=1&search=fit
  @Get()
  findAll(@Query(new SchemaValidationPipe(reviewQuerySchema, 'review filters')) query: any) {
    trace('controller', 'ReviewsController.findAll');
    return this.reviewsService.findAll(query);
  }

  // POST /reviews
  @Post()
  @HttpCode(201)
  create(@Body(new SchemaValidationPipe(createReviewSchema, 'review')) dto: any) {
    trace('controller', 'ReviewsController.create');
    return this.reviewsService.create(dto);
  }
}
