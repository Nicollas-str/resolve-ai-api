import { Injectable } from '@nestjs/common';

import { CATEGORIES } from './constants/categories.constants.js';

@Injectable()
export class CategoriesService {
  findAll() {
    return CATEGORIES;
  }
}
