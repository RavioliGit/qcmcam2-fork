import { openDB } from '../../../public/js/libs/idb7.1.1.js';
export const storage = {
    isAvailable() {
        if (this.db === null)
            return false;
        return true;
    },
    db: await openDB('db_qcmcam2', 1, {
        upgrade(db, oldversion, newversion) {
            console.log(oldversion, newversion);
            switch (oldversion) {
                case 0:
                    if (!db.objectStoreNames.contains('store_data'))
                        db.createObjectStore('store_data', { keyPath: 'uid' });
                    if (!db.objectStoreNames.contains('store_questions'))
                        db.createObjectStore('store_questions', { keyPath: 'uid' });
                    if (!db.objectStoreNames.contains('store_qcms'))
                        db.createObjectStore('store_qcms', { keyPath: 'uid' });
                    if (!db.objectStoreNames.contains('store_settings'))
                        db.createObjectStore('store_settings', { keyPath: 'uid' });
                    break;
            }
        }
    }),
    session: {
        get(key) {
            const value = sessionStorage.getItem(key);
            if (value !== null)
                return value;
        },
        set(key, value) {
            sessionStorage.setItem(key, value);
        }
    }
};
export default storage;
