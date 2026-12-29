import { signal } from '@angular/core';
import { of, throwError } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import { ApiNamesService } from './api-names.service';
import { RbacApiService } from './rbac-api.service';
import { CatalogItem, MenuNode } from './rbac.models';

const catalog = [{ apiId: 25, name: 'RENAMED_04', portalPath: '/vahan/04' }] as CatalogItem[];
const menu = [{ code: 'VAHAN', label: 'Vahan', path: '/vahan', children: [
  { code: 'VAHAN_04', label: 'Vahan 04', path: '/vahan/04' }, { code: 'VAHAN_05', label: 'Vahan 05', path: '/vahan/05' }
] }] as unknown as MenuNode[];

const auth = { navigation: signal(menu) } as unknown as AuthService;

describe('ApiNamesService', () => {
  it('takes the catalog name, then the menu label, then the path', () => {
    const names = new ApiNamesService({ catalog: () => of(catalog) } as unknown as RbacApiService, auth);
    names.load();
    expect(names.forPath('/vahan/04')).toBe('RENAMED_04');
    expect(names.forPath('/vahan/05')).toBe('Vahan 05');
    expect(names.forPath('/vahan')).toBe('Vahan');
    expect(names.forPath('/vahan/06')).toBe('VAHAN 06');
    expect(names.item(25)?.name).toBe('RENAMED_04');
  });

  it('loads once, and again only after a failure', () => {
    let calls = 0;
    let fail = true;
    const api = { catalog: () => (calls++, fail ? throwError(() => new Error('down')) : of(catalog)) };
    const names = new ApiNamesService(api as unknown as RbacApiService, auth);
    names.load();
    fail = false;
    names.load();
    names.load();
    expect(calls).toBe(2);
    expect(names.forPath('/vahan/04')).toBe('RENAMED_04');
  });
});
