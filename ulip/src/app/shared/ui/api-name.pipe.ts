import { Pipe, PipeTransform } from '@angular/core';
import { ApiNamesService } from '../../core/api/api-names.service';

/** Backend name of a portal page: {{ '/vahan/04' | apiName }}. Impure: the names arrive after the first render. */
@Pipe({ name: 'apiName', standalone: false, pure: false })
export class ApiNamePipe implements PipeTransform {
  constructor(private names: ApiNamesService) {
    names.load();
  }

  transform(path: string): string {
    return this.names.forPath(path);
  }
}
