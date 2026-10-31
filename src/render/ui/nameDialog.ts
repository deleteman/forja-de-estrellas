// Diálogo para poner nombre (HTML de verdad, para que el móvil saque su teclado).

export class NameDialog {
  private readonly dialog: HTMLDialogElement;
  private readonly input: HTMLInputElement;
  private onDone: ((name: string) => void) | null = null;

  constructor(parent: HTMLElement) {
    this.dialog = document.createElement('dialog');
    this.dialog.className = 'name-dialog';
    this.dialog.innerHTML = `
      <form method="dialog">
        <label for="name-input">Ponle nombre</label>
        <input id="name-input" maxlength="24" autocomplete="off" enterkeyhint="done" />
        <div class="row">
          <!-- «Vale» va primero para que Enter lo elija; el CSS lo pinta a la derecha. -->
          <button value="ok" type="submit" class="primary">Vale</button>
          <button value="cancel" type="submit">Cancelar</button>
        </div>
      </form>`;
    parent.appendChild(this.dialog);
    this.input = this.dialog.querySelector('input')!;
    this.dialog.addEventListener('close', () => {
      if (this.dialog.returnValue === 'ok' && this.onDone) this.onDone(this.input.value);
      this.onDone = null;
    });
  }

  get isOpen(): boolean {
    return this.dialog.open;
  }

  ask(current: string, onDone: (name: string) => void): void {
    this.onDone = onDone;
    this.input.value = current;
    this.dialog.returnValue = '';
    this.dialog.showModal();
    this.input.focus();
    this.input.select();
  }
}
