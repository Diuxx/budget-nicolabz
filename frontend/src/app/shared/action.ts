import { Component, CUSTOM_ELEMENTS_SCHEMA, input, computed } from '@angular/core';
@Component({
  selector: 'pecule-action',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  host: { style: 'display:contents' },
  template: ` <wa-tooltip [attr.for]="id()">{{ label() }}</wa-tooltip>
    <wa-button
      [id]="id()"
      type="button"
      size="xs"
      appearance="outlined"
      variant="neutral"
      class="mini-icon"
      [attr.data-action]="action()"
      [attr.data-id]="item()"
      [attr.aria-label]="label()"
      [title]="label()"
      ><svg class="nz-icon nz-icon-sm" aria-hidden="true">
        <use [attr.href]="'/nicolabz/icons/icons.svg#' + icon()" /></svg
    ></wa-button>`,
})
export class Action {
  action = input.required<string>();
  item = input.required<string>();
  label = input.required<string>();
  icon = input.required<string>();
  id = computed(() => 'action-' + this.action() + '-' + this.item());
}
