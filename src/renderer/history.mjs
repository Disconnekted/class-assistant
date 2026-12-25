// One list of changes for the Undo and Redo buttons, whatever was changed.

export class History {
  #done = [];
  #undone = [];
  constructor(onChange) { this.onChange = onChange; }

  /** @param change {what, undo(), redo(), pdf?} `pdf` is set for marks, which can only be undone while that PDF is open. */
  add(change) {
    this.#done.push(change);
    if (this.#done.length > 300) this.#done.shift();
    this.#undone = [];
    this.onChange(this);
    return change;
  }
  undo() { return this.#move(this.#done, this.#undone, 'undo'); }
  redo() { return this.#move(this.#undone, this.#done, 'redo'); }
  #move(from, to, way) {
    const change = from.pop();
    if (!change) return null;
    change[way]();
    to.push(change);
    this.onChange(this);
    return change;
  }
  /** Drops the changes to marks when their PDF is closed. */
  closePdf() {
    this.#done = this.#done.filter((change) => !change.pdf);
    this.#undone = this.#undone.filter((change) => !change.pdf);
    this.onChange(this);
  }
  get next() { return this.#done.at(-1); }
  get nextRedo() { return this.#undone.at(-1); }
}
