import { Injectable } from '@angular/core';

/** One enrolled person, persisted in localStorage. A person can have several templates (added by
 *  enrolling more photos of them); 1:N search takes the best score across them. */
export interface Person {
  id: string;
  name: string;
  /** Base64 face templates, compared with FaceTemplate.verify. */
  templates: string[];
  /** A small JPEG data: URI of the enrolled face, for display. */
  photo: string;
  createdAt: number;
}

const KEY = 'qsv.enrolled.v2';

/** Enrolled-faces store backed by localStorage. Enrolling a known name adds a template to that
 *  person; a new name creates a new person. */
@Injectable({ providedIn: 'root' })
export class FaceStore {
  private people: Person[] = this.load();

  private load(): Person[] {
    try {
      const raw = localStorage.getItem(KEY);
      return raw ? (JSON.parse(raw) as Person[]) : [];
    } catch {
      return [];
    }
  }

  private save() {
    localStorage.setItem(KEY, JSON.stringify(this.people));
  }

  all(): Person[] {
    return [...this.people].sort((a, b) => b.createdAt - a.createdAt);
  }

  list(): Person[] {
    return this.people;
  }

  count(): number {
    return this.people.length;
  }

  get(id: string): Person | undefined {
    return this.people.find((p) => p.id === id);
  }

  findByName(name: string): Person | undefined {
    const n = name.trim().toLowerCase();
    return this.people.find((p) => p.name.toLowerCase() === n);
  }

  /** Enrolls a face. A known name gets this photo as an extra template; otherwise a new person. */
  enroll(name: string, template: string, photo: string): Person {
    const clean = name.trim() || 'Unnamed';
    let person = this.findByName(clean);
    if (person) {
      person.templates.push(template);
    } else {
      person = {
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        name: clean,
        templates: [template],
        photo,
        createdAt: Date.now(),
      };
      this.people.push(person);
    }
    this.save();
    return person;
  }

  remove(id: string) {
    this.people = this.people.filter((p) => p.id !== id);
    this.save();
  }

  clear() {
    this.people = [];
    this.save();
  }
}
