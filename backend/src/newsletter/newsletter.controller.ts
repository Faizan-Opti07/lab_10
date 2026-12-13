import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { AdminOnly } from '../common/decorators/admin-only.decorator';
import { Schema, SchemaValidationPipe } from '../common/pipes/schema-validation.pipe';
import { trace } from '../common/request-context';
import { EMAIL } from '../orders/orders.schemas';
import { NewsletterService } from './newsletter.service';

const subscribeSchema: Schema = {
  email: { type: 'string', required: true, maxLength: 120, pattern: EMAIL, patternMessage: 'must be a valid email address' },
};

@Controller('newsletter')
export class NewsletterController {
  constructor(private readonly newsletterService: NewsletterService) {}

  // GET /newsletter?search=   (staff only: subscriber emails are personal data)
  @Get()
  @AdminOnly()
  findAll(@Query(new SchemaValidationPipe({ search: { type: 'string', maxLength: 120 } }, 'search')) query: { search?: string }) {
    trace('controller', 'NewsletterController.findAll');
    return this.newsletterService.findAll(query);
  }

  // POST /newsletter/subscribe
  @Post('subscribe')
  @HttpCode(201)
  subscribe(@Body(new SchemaValidationPipe(subscribeSchema, 'subscription')) body: { email: string }) {
    trace('controller', 'NewsletterController.subscribe');
    return this.newsletterService.subscribe(body);
  }
}
