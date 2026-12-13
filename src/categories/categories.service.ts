import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Role } from '../common/enums.js';
import type { AuthenticatedUser } from '../common/types.js';
import { FIXFLOW_STORE } from '../storage/fixflow-store.contract.js';
import type { FixflowStore } from '../storage/fixflow-store.contract.js';
import type { CategoryRecord } from '../storage/storage.types.js';
import { CreateCategoryDto, UpdateCategoryDto } from './categories.dto.js';

@Injectable()
export class CategoriesService {
  constructor(@Inject(FIXFLOW_STORE) private readonly store: FixflowStore) {}

  /** Everyone sees active categories; only a dispatcher may include inactive ones. */
  list(
    actor: AuthenticatedUser,
    includeInactive = false,
  ): Promise<CategoryRecord[]> {
    if (includeInactive && actor.role !== Role.DISPATCHER) {
      throw new ForbiddenException(
        'Only a dispatcher can list inactive categories',
      );
    }
    return this.store.listCategories(includeInactive);
  }

  create(dto: CreateCategoryDto): Promise<CategoryRecord> {
    return this.store.transaction(async (repo) => {
      if (await repo.findCategoryByName(dto.name)) {
        throw new ConflictException(
          `A category named "${dto.name}" already exists`,
        );
      }
      return repo.createCategory({
        name: dto.name,
        description: dto.description,
        active: dto.active ?? true,
      });
    });
  }

  /** Updates name/description or (de)activates. Historical requests are never touched. */
  update(id: number, dto: UpdateCategoryDto): Promise<CategoryRecord> {
    return this.store.transaction(async (repo) => {
      const existing = await repo.findCategoryById(id);
      if (!existing) throw new NotFoundException(`Category ${id} not found`);
      if (dto.name !== undefined) {
        const clash = await repo.findCategoryByName(dto.name);
        if (clash && clash.id !== id) {
          throw new ConflictException(
            `A category named "${dto.name}" already exists`,
          );
        }
      }
      const updated = await repo.updateCategory(id, {
        name: dto.name,
        description: dto.description,
        active: dto.active,
      });
      return updated!;
    });
  }
}
