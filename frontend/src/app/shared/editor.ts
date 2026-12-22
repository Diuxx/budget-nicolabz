import {
  ChangeDetectorRef,
  Component,
  CUSTOM_ELEMENTS_SCHEMA,
  ElementRef,
  inject,
  viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormRecord, FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { BudgetStore } from '../core/budget.store';
import { Application } from '../core/application';

interface Field {
  name: string;
  label: string;
  type: string;
  value?: string | number;
  required?: boolean;
  additional?: boolean;
  min?: number;
  step?: number;
  options?: { value: string; label: string }[];
}
type Values = Record<string, string | number | null>;
type Dialog = HTMLElement & { open: boolean; label: string };
@Component({
  selector: 'pecule-editor',
  imports: [ReactiveFormsModule, NgTemplateOutlet],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  templateUrl: './editor.html',
})
export class Editor {
  private app = inject(Application);
  private store = inject(BudgetStore);
  private openedAt = '';
  private detector = inject(ChangeDetectorRef);
  private element = viewChild.required<ElementRef<Dialog>>('dialog');
  private get dialog() {
    return this.element().nativeElement;
  }
  form = new FormRecord<FormControl<string>>({});
  fields: Field[] = [];
  additional: Field[] = [];
  description = '';
  record = false;
  copy = false;
  private save?: (values: Values) => void;
  openForm = (
    title: string,
    fields: Field[],
    save: (values: Values) => void,
    description = '',
    extra = '',
    formClass = '',
  ) => {
    this.fields = fields.filter((f) => !f.additional);
    this.additional = fields.filter((f) => f.additional);
    this.description = description;
    this.copy = Boolean(extra);
    this.record = formClass === 'record-form';
    this.save = save;
    this.openedAt = this.store.date();
    this.form = new FormRecord<FormControl<string>>({});
    for (const f of fields)
      this.form.addControl(f.name, new FormControl(String(f.value ?? ''), { nonNullable: true }));
    this.dialog.label = title;
    // The shared field rules attach to Web Awesome controls immediately after opening.
    this.detector.detectChanges();
    this.dialog.open = true;
  };
  private field(name: string) {
    return this.dialog.querySelector<HTMLInputElement>('[name="' + name + '"]');
  }
  copyPlannedReal = () => {
    for (const suffix of ['Amount', 'Date']) {
      const source = this.field('planned' + suffix);
      if (source) this.form.controls['real' + suffix].setValue(source.value);
    }
  };
  submit() {
    if (this.openedAt !== this.store.date())
      return this.app.showToast('Le mois a changé. Rouvrez le formulaire.', true);
    const values: Values = {};
    for (const f of [...this.fields, ...this.additional]) {
      const element = this.field(f.name)!;
      const control = this.form.controls[f.name];
      // Linked accounts can be updated programmatically without an input event.
      control.setValue(String(element.value ?? '').trim(), { emitModelToViewChange: false });
      control.setValidators(!element.disabled && f.required !== false ? [Validators.required] : []);
      control.updateValueAndValidity();
      if (control.invalid) return this.app.showToast('Complétez les champs obligatoires.', true);
      const value =
        f.type === 'number' ? (control.value === '' ? null : Number(control.value)) : control.value;
      if (typeof value === 'number' && !Number.isFinite(value))
        return this.app.showToast('Montant invalide.', true);
      values[f.name] = value;
    }
    try {
      this.app.mutate(() => this.save!(values));
      this.dialog.open = false;
    } catch (error) {
      this.app.showToast(error instanceof Error ? error.message : String(error), true);
    }
  }
}
