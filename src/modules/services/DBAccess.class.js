export class DBAccess {
    constructor() {
        this.dbAccess = undefined;
        this.db = undefined;
    }
    async connect(dbName, storeName) {
        if (this.db !== undefined) {
            return this.db;
        }
        let attempts = 3;
        const request = indexedDB.open(dbName, 2);
        return await new Promise((resolve, reject) => {
            request.onerror = async (error) => {
                attempts--;
                if (attempts > 0) {
                    return await this.connect(dbName, storeName);
                }
                reject(error);
            };
            request.onsuccess = () => {
                this.db = request.result;
                resolve(this.db);
            };
            request.onupgradeneeded = () => {
                this.db = request.result;
                request.result.createObjectStore(storeName, { keyPath: 'uid' });
                resolve(this.db);
            };
        });
    }
    get instance() {
        // eslint-disable-next-line no-return-assign
        return (this.dbAccess !== undefined) ? this.dbAccess : this.dbAccess = new DBAccess();
    }
}
