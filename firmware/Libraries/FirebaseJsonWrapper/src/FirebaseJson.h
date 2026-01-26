#ifndef FIREBASE_JSON_H
#define FIREBASE_JSON_H

#include <FirebaseClient.h>
#include <ArduinoJson.h>
#include "FirebaseJsonFirestore.h"
#include "FirebaseJsonRTDB.h"

namespace FirebaseJsonWrapper {

class FirebaseJson {
private:
    AsyncClientClass* _client;
    FirebaseApp _app;
    UserAuth* _userAuth = nullptr;
    
    String _dbUrl;
    String _projectId;
    String _dbId;
    
    FirestoreWrapper* _firestore = nullptr;
    RTDBWrapper* _rtdb = nullptr;

public:
    FirebaseJson() : _client(nullptr), _dbId("(default)") {}
    
    ~FirebaseJson() {
        if (_firestore) delete _firestore;
        if (_rtdb) delete _rtdb;
        if (_userAuth) delete _userAuth;
    }

    void begin(AsyncClientClass& client, const String& apiKey, const String& email, const String& password, const String& projectId = "", const String& databaseUrl = "", const String& databaseId = "(default)") {
        _client = &client;
        _projectId = projectId;
        _dbUrl = databaseUrl;
        _dbId = databaseId;

        if (_userAuth) delete _userAuth;
        _userAuth = new UserAuth(apiKey, email, password, 3000);

        initializeApp(*_client, _app, getAuth(*_userAuth));
        
        // Setup initial bindings if they exist
        if (_firestore) _firestore->bind(_app);
        if (_rtdb) _rtdb->bind(_app);
    }

    void loop() {
        _app.loop();
    }

    bool isReady() {
        return _app.ready();
    }

    FirestoreWrapper& firestore() {
        if (!_firestore) {
            _firestore = new FirestoreWrapper(*_client, _projectId, _dbId);
            _firestore->bind(_app); // Critical: Bind to Auth
        }
        return *_firestore;
    }

    RTDBWrapper& rtdb() {
        if (!_rtdb) {
            _rtdb = new RTDBWrapper(*_client, _dbUrl);
            _rtdb->bind(_app); // Critical: Bind to Auth
        }
        return *_rtdb;
    }
    
    AsyncClientClass* getClient() { return _client; }
    FirebaseApp& getApp() { return _app; }

    FirebaseError lastError() {
        if (_client) return _client->lastError();
        return FirebaseError();
    }
};

}

using FirebaseJsonWrapper::FirebaseJson;

#endif
