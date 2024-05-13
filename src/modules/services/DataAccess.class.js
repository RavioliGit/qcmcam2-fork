import { DBAccess } from './DBAccess.class.js';
export class DataAccess {
    constructor(dbName, storeName) {
        this.storeName = storeName;
        this.connection = new DBAccess().instance.connect(dbName, storeName);
    }
    async add(item) {
        const db = await this.connection;
        const request = db.transaction([this.storeName], 'readwrite')
            .objectStore(this.storeName)
            .add(item);
        return await this.requestHandler(request);
    }
    async retrieve() {
        const db = await this.connection;
        const store = db.transaction([this.storeName], 'readonly')
            .objectStore(this.storeName);
        return await new Promise((resolve, reject) => {
            const result = [];
            store.openCursor().onsuccess = event => {
                const cursor = event.target.result;
                // eslint-disable-next-line @typescript-eslint/strict-boolean-expressions
                if (cursor) {
                    result.push(cursor.value);
                    cursor.continue();
                }
                else {
                    // eslint-disable-next-line @typescript-eslint/no-confusing-void-expression
                    return resolve(result);
                }
            };
        });
    }
    async update(item) {
        const db = await this.connection;
        const request = db.transaction([this.storeName], 'readwrite')
            .objectStore(this.storeName)
            .put(item);
        return await this.requestHandler(request);
    }
    async get(uid) {
        const db = await this.connection;
        const request = db.transaction([this.storeName], 'readonly')
            .objectStore(this.storeName)
            .get(uid);
        return await this.requestHandler(request);
    }
    async remove(uid) {
        const db = await this.connection;
        const request = db.transaction([this.storeName], 'readwrite')
            .objectStore(this.storeName)
            .delete(uid);
        return await this.requestHandler(request);
    }
    // eslint-disable-next-line @typescript-eslint/promise-function-async
    requestHandler(request) {
        return new Promise((resolve, reject) => {
            request.onsuccess = () => { resolve(request.result); };
            request.onerror = () => { reject(request.result); };
        });
    }
}
