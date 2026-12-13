import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseInterceptors,
} from '@nestjs/common';
import { CurrentUser, Roles, TraceLifecycle } from '../common/decorators.js';
import { Role } from '../common/enums.js';
import { LifecycleTraceInterceptor } from '../common/interceptors.js';
import { LifecycleTracer } from '../common/lifecycle-tracer.js';
import { NonEmptyBodyPipe, ParseIdPipe } from '../common/pipes.js';
import type { AuthenticatedUser, FixflowHttpRequest } from '../common/types.js';
import {
  AssignRequestDto,
  CreateRequestDto,
  FeedbackDto,
  ListRequestsQueryDto,
  ReopenRequestDto,
  ResolveRequestDto,
  UpdateRequestDto,
} from './requests.dto.js';
import { RequestsService } from './requests.service.js';

/**
 * HTTP layer only: routing, status codes, DTO binding and role metadata.
 * Ownership, capacity and status-transition rules are enforced in RequestsService.
 */
@Controller('requests')
export class RequestsController {
  constructor(
    private readonly requests: RequestsService,
    private readonly tracer: LifecycleTracer,
  ) {}

  /** POST /api/requests - requester. Instrumented route for the lifecycle evidence. */
  @Post()
  @Roles(Role.REQUESTER)
  @TraceLifecycle()
  @UseInterceptors(LifecycleTraceInterceptor)
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateRequestDto,
    @Req() req: FixflowHttpRequest,
  ) {
    const trace = this.tracer.enabled;
    if (trace) {
      this.tracer.log(
        req.requestId,
        `[6] pipe ValidationPipe (global): body validated and transformed (instanceof CreateRequestDto = ${dto instanceof CreateRequestDto})`,
      );
      this.tracer.log(
        req.requestId,
        '[7] controller RequestsController.create: calling RequestsService.create',
      );
    }
    const result = await this.requests.create(user, dto);
    if (trace)
      this.tracer.log(
        req.requestId,
        `[8] service RequestsService.create: stored request #${result.request.id} with OPEN history event`,
      );
    return result;
  }

  /** GET /api/requests - scoped list with search, filters and pagination. */
  @Get()
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListRequestsQueryDto,
  ) {
    return this.requests.list(user, query);
  }

  /** GET /api/requests/:id - details with assignment and chronological history (scoped). */
  @Get(':id')
  details(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIdPipe) id: number,
  ) {
    return this.requests.getDetails(user, id);
  }

  /** PATCH /api/requests/:id - owner edits an OPEN request. */
  @Patch(':id')
  @Roles(Role.REQUESTER)
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIdPipe) id: number,
    @Body(NonEmptyBodyPipe) dto: UpdateRequestDto,
  ) {
    return this.requests.update(user, id, dto);
  }

  @Post(':id/cancel')
  @Roles(Role.REQUESTER)
  @HttpCode(HttpStatus.OK)
  cancel(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIdPipe) id: number,
  ) {
    return this.requests.cancel(user, id);
  }

  @Post(':id/assign')
  @Roles(Role.DISPATCHER)
  @HttpCode(HttpStatus.OK)
  assign(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: AssignRequestDto,
  ) {
    return this.requests.assign(user, id, dto.technicianId);
  }

  @Post(':id/start')
  @Roles(Role.TECHNICIAN)
  @HttpCode(HttpStatus.OK)
  start(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIdPipe) id: number,
  ) {
    return this.requests.start(user, id);
  }

  @Post(':id/resolve')
  @Roles(Role.TECHNICIAN)
  @HttpCode(HttpStatus.OK)
  resolve(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: ResolveRequestDto,
  ) {
    return this.requests.resolve(user, id, dto);
  }

  @Post(':id/close')
  @Roles(Role.REQUESTER)
  @HttpCode(HttpStatus.OK)
  close(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIdPipe) id: number,
  ) {
    return this.requests.close(user, id);
  }

  @Post(':id/reopen')
  @Roles(Role.REQUESTER)
  @HttpCode(HttpStatus.OK)
  reopen(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: ReopenRequestDto,
  ) {
    return this.requests.reopen(user, id, dto);
  }

  /** POST /api/requests/:id/feedback - owner, CLOSED requests only (201). */
  @Post(':id/feedback')
  @Roles(Role.REQUESTER)
  feedback(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: FeedbackDto,
  ) {
    return this.requests.submitFeedback(user, id, dto);
  }
}
