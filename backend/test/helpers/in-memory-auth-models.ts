import * as crypto from "node:crypto";
import { Types } from "mongoose";

type Doc = Record<string, unknown> & { _id: string; createdAt: Date; updatedAt: Date };

function applyDotSet(target: Record<string, unknown>, setObj: Record<string, unknown>): void {
  for (const [key, value] of Object.entries(setObj)) {
    if (!key.includes(".")) {
      target[key] = value;
      continue;
    }
    const parts = key.split(".");
    let cursor = target;
    for (let i = 0; i < parts.length - 1; i += 1) {
      const seg = parts[i]!;
      if (!cursor[seg] || typeof cursor[seg] !== "object") {
        cursor[seg] = {};
      }
      cursor = cursor[seg] as Record<string, unknown>;
    }
    cursor[parts[parts.length - 1]!] = value;
  }
}

function applyDotUnset(target: Record<string, unknown>, unsetObj: Record<string, unknown>): void {
  for (const key of Object.keys(unsetObj)) {
    if (!key.includes(".")) {
      delete target[key];
      continue;
    }
    const parts = key.split(".");
    let cursor: Record<string, unknown> | undefined = target;
    for (let i = 0; i < parts.length - 1; i += 1) {
      const next = cursor?.[parts[i]!];
      if (!next || typeof next !== "object") {
        cursor = undefined;
        break;
      }
      cursor = next as Record<string, unknown>;
    }
    if (cursor) {
      delete cursor[parts[parts.length - 1]!];
    }
  }
}

function getPathValue(root: unknown, path: string): unknown {
  if (!path.includes(".")) {
    return root && typeof root === "object" ? (root as Record<string, unknown>)[path] : undefined;
  }
  const parts = path.split(".");
  let current: unknown = root;
  for (let i = 0; i < parts.length; i += 1) {
    if (current === null || current === undefined) return undefined;
    if (Array.isArray(current)) {
      const rest = parts.slice(i).join(".");
      return current.flatMap((entry) => {
        const val = getPathValue(entry, rest);
        return Array.isArray(val) ? val : val === undefined ? [] : [val];
      });
    }
    if (typeof current === "object") {
      current = (current as Record<string, unknown>)[parts[i]!];
    } else {
      return undefined;
    }
  }
  return current;
}

function matchesQuery(doc: Doc, query: Record<string, unknown>): boolean {
  for (const [key, expected] of Object.entries(query)) {
    if (key === "$or" && Array.isArray(expected)) {
      const anyMatched = expected.some(
        (sub) =>
          sub && typeof sub === "object" && matchesQuery(doc, sub as Record<string, unknown>),
      );
      if (!anyMatched) return false;
      continue;
    }
    if (key === "$and" && Array.isArray(expected)) {
      const allMatched = expected.every(
        (sub) =>
          sub && typeof sub === "object" && matchesQuery(doc, sub as Record<string, unknown>),
      );
      if (!allMatched) return false;
      continue;
    }
    const actual = getPathValue(doc, key);
    if (expected instanceof RegExp) {
      if (Array.isArray(actual)) {
        if (!actual.some((entry) => expected.test(String(entry ?? "")))) return false;
      } else if (!expected.test(String(actual ?? ""))) {
        return false;
      }
      continue;
    }
    if (expected === null || expected === undefined) {
      if (actual !== null && actual !== undefined) return false;
      continue;
    }
    if (
      typeof expected === "object" &&
      !(expected instanceof Date) &&
      !(expected instanceof Types.ObjectId)
    ) {
      const ops = expected as Record<string, unknown>;
      if ("$lt" in ops && !((actual as number | Date) < (ops.$lt as number | Date))) return false;
      if ("$gte" in ops && !((actual as number | Date) >= (ops.$gte as number | Date))) {
        return false;
      }
      if ("$ne" in ops && String(actual) === String(ops.$ne)) return false;
      if ("$in" in ops && Array.isArray(ops.$in) && !ops.$in.map(String).includes(String(actual))) {
        return false;
      }
      continue;
    }
    if (Array.isArray(actual)) {
      if (!actual.map(String).includes(String(expected))) return false;
      continue;
    }
    if (String(actual) !== String(expected)) return false;
  }
  return true;
}

class InMemoryQuery<T extends Doc> {
  private sortSpec: Record<string, number> | null = null;
  private skipCount = 0;
  private limitCount: number | null = null;
  private single = false;

  constructor(
    private readonly docs: T[],
    private readonly query: Record<string, unknown>,
    single: boolean,
  ) {
    this.single = single;
  }

  select(_fields: string) {
    return this;
  }

  sort(spec: Record<string, number>) {
    this.sortSpec = spec;
    return this;
  }

  skip(n: number) {
    this.skipCount = Math.max(0, n);
    return this;
  }

  limit(n: number) {
    this.limitCount = Math.max(0, n);
    return this;
  }

  async exec(): Promise<T | T[] | null> {
    let matched = this.docs.filter((d) => matchesQuery(d, this.query));
    if (this.sortSpec) {
      const [[field, dir]] = Object.entries(this.sortSpec);
      matched = [...matched].sort((a, b) => {
        const avRaw = a[field];
        const bvRaw = b[field];
        const av = avRaw instanceof Date ? avRaw.getTime() : String(avRaw ?? "");
        const bv = bvRaw instanceof Date ? bvRaw.getTime() : String(bvRaw ?? "");
        return dir < 0 ? (bv > av ? 1 : -1) : av > bv ? 1 : -1;
      });
    }
    if (this.single) {
      return matched[0] ?? null;
    }
    const sliced = this.skipCount > 0 ? matched.slice(this.skipCount) : matched;
    return this.limitCount !== null ? sliced.slice(0, this.limitCount) : sliced;
  }
}

export class InMemoryModel<T extends Doc = Doc> {
  readonly items: T[] = [];

  constructor(private readonly uniqueFields: string[] = []) {}

  private wrapDoc(doc: T): T {
    return Object.assign(doc, {
      async save() {
        doc.updatedAt = new Date();
        return doc;
      },
      toJSON() {
        const copy: Record<string, unknown> = { ...doc };
        delete copy.passwordHash;
        delete copy.__v;
        delete copy.save;
        delete copy.toJSON;
        return copy;
      },
    });
  }

  async create(data: Record<string, unknown>): Promise<T> {
    for (const field of this.uniqueFields) {
      if (data[field] !== undefined && data[field] !== null) {
        const dup = this.items.find((x) => x[field] === data[field]);
        if (dup) {
          const err = new Error("E11000 duplicate key error") as Error & { code: number };
          err.code = 11000;
          throw err;
        }
      }
    }
    const now = new Date();
    const created = this.wrapDoc({
      ...data,
      _id: crypto.randomBytes(12).toString("hex"),
      createdAt: now,
      updatedAt: now,
    } as T);
    this.items.push(created);
    return created;
  }

  find(query: Record<string, unknown> = {}) {
    return new InMemoryQuery(this.items, query, false);
  }

  findOne(query: Record<string, unknown>) {
    return new InMemoryQuery(this.items, query, true);
  }

  findById(id: string) {
    return new InMemoryQuery(this.items, { _id: id }, true);
  }

  countDocuments(query: Record<string, unknown>) {
    return {
      exec: async () => this.items.filter((d) => matchesQuery(d, query)).length,
    };
  }

  findByIdAndUpdate(id: string, update: Record<string, unknown>, options?: { new?: boolean }) {
    return this.findOneAndUpdate({ _id: id }, update, options);
  }

  findOneAndUpdate(
    query: Record<string, unknown>,
    update: Record<string, unknown>,
    _options?: { new?: boolean },
  ) {
    return {
      exec: async () => {
        const target = this.items.find((d) => matchesQuery(d, query));
        if (!target) return null;
        if (update.$set && typeof update.$set === "object") {
          applyDotSet(target as Record<string, unknown>, update.$set as Record<string, unknown>);
        }
        if (update.$unset && typeof update.$unset === "object") {
          applyDotUnset(
            target as Record<string, unknown>,
            update.$unset as Record<string, unknown>,
          );
        }
        if (update.$inc && typeof update.$inc === "object") {
          for (const [k, v] of Object.entries(update.$inc as Record<string, number>)) {
            (target as Record<string, unknown>)[k] =
              Number((target as Record<string, unknown>)[k] ?? 0) + Number(v);
          }
        }
        target.updatedAt = new Date();
        return target;
      },
    };
  }

  updateOne(query: Record<string, unknown>, update: Record<string, unknown>) {
    return {
      exec: async () => {
        const target = this.items.find((d) => matchesQuery(d, query));
        if (!target) return { modifiedCount: 0 };
        if (update.$set && typeof update.$set === "object") {
          applyDotSet(target as Record<string, unknown>, update.$set as Record<string, unknown>);
        }
        if (update.$unset && typeof update.$unset === "object") {
          applyDotUnset(
            target as Record<string, unknown>,
            update.$unset as Record<string, unknown>,
          );
        }
        target.updatedAt = new Date();
        return { modifiedCount: 1 };
      },
    };
  }

  updateMany(query: Record<string, unknown>, update: Record<string, unknown>) {
    return {
      exec: async () => {
        let modifiedCount = 0;
        for (const target of this.items) {
          if (matchesQuery(target, query)) {
            if (update.$set && typeof update.$set === "object") {
              applyDotSet(
                target as Record<string, unknown>,
                update.$set as Record<string, unknown>,
              );
            }
            if (update.$unset && typeof update.$unset === "object") {
              applyDotUnset(
                target as Record<string, unknown>,
                update.$unset as Record<string, unknown>,
              );
            }
            target.updatedAt = new Date();
            modifiedCount += 1;
          }
        }
        return { modifiedCount };
      },
    };
  }

  deleteOne(query: Record<string, unknown>) {
    return {
      exec: async () => {
        const index = this.items.findIndex((d) => matchesQuery(d, query));
        if (index < 0) return { deletedCount: 0 };
        this.items.splice(index, 1);
        return { deletedCount: 1 };
      },
    };
  }

  deleteMany(query: Record<string, unknown>) {
    return {
      exec: async () => {
        let deletedCount = 0;
        for (let i = this.items.length - 1; i >= 0; i--) {
          if (matchesQuery(this.items[i]!, query)) {
            this.items.splice(i, 1);
            deletedCount += 1;
          }
        }
        return { deletedCount };
      },
    };
  }
}
