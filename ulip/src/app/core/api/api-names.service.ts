import { Injectable, computed, signal } from '@angular/core';
import { AuthService } from '../auth/auth.service';
import { RbacApiService } from './rbac-api.service';
import { CatalogItem, MenuNode } from './rbac.models';

/**
 * API names as the backend has them, so no page carries its own. Source: the published catalog
 * (ulip-rbac reads the name from m_api), then the user's menu label for the same page.
 */
@Injectable({ providedIn: 'root' })
export class ApiNamesService {
  private readonly items = signal<CatalogItem[]>([]);
  private readonly byPath = computed(() => new Map(this.items().filter(i => i.portalPath).map(i => [i.portalPath!, i])));
  private readonly byId = computed(() => new Map(this.items().map(i => [i.apiId, i])));
  private requested = false;

  constructor(private api: RbacApiService, private auth: AuthService) {}

  /** Loads the catalog once; a failed load is tried again by the next page. */
  load(): void {
    if (!this.requested) {
      this.refresh();
    }
  }

  refresh(): void {
    this.requested = true;
    this.api.catalog().subscribe({
      next: items => this.items.set(items),
      error: () => (this.requested = false)
    });
  }

  item(apiId: number): CatalogItem | undefined {
    return this.byId().get(apiId);
  }

  /** Name for a portal path: '/vahan/04' (an API) or '/vahan' (a module). */
  forPath(path: string): string {
    return this.byPath().get(path)?.name
      ?? this.menuLabel(this.auth.navigation(), path)
      ?? path.replace(/^\//, '').replace(/\//g, ' ').toUpperCase();
  }

  private menuLabel(nodes: MenuNode[], path: string): string | undefined {
    for (const n of nodes) {
      const label = n.path === path ? n.label : this.menuLabel(n.children ?? [], path);
      if (label) {
        return label;
      }
    }
    return undefined;
  }
}
