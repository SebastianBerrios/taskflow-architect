import type { TaskProps } from '../domain/task.js';
import type { Page, TaskQuery, TaskReader } from './ports/task.repository.js';

export class ListTasks {
  constructor(private readonly tasks: TaskReader) {}

  async execute(query: TaskQuery): Promise<Page<TaskProps>> {
    const page = await this.tasks.list(query);
    return { ...page, items: page.items.map((task) => task.toSnapshot()) };
  }
}
