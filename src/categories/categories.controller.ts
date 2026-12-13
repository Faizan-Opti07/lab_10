import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser, Roles } from '../common/decorators.js';
import { Role } from '../common/enums.js';
import { NonEmptyBodyPipe, ParseIdPipe } from '../common/pipes.js';
import type { AuthenticatedUser } from '../common/types.js';
import {
  CreateCategoryDto,
  ListCategoriesQueryDto,
  UpdateCategoryDto,
} from './categories.dto.js';
import { CategoriesService } from './categories.service.js';

@Controller('categories')
export class CategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  /** GET /api/categories - any authenticated user; active categories only. */
  @Get()
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListCategoriesQueryDto,
  ) {
    return this.categories.list(user, query.includeInactive ?? false);
  }

  /** POST /api/categories - dispatcher. */
  @Post()
  @Roles(Role.DISPATCHER)
  create(@Body() dto: CreateCategoryDto) {
    return this.categories.create(dto);
  }

  /** PATCH /api/categories/:id - dispatcher; update or deactivate ({ "active": false }). */
  @Patch(':id')
  @Roles(Role.DISPATCHER)
  update(
    @Param('id', ParseIdPipe) id: number,
    @Body(NonEmptyBodyPipe) dto: UpdateCategoryDto,
  ) {
    return this.categories.update(id, dto);
  }
}
