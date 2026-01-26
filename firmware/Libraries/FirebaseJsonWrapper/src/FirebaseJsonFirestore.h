#ifndef FIREBASE_JSON_FIRESTORE_H
#define FIREBASE_JSON_FIRESTORE_H

#include <ArduinoJson.h>
#include <FirebaseClient.h>
#include "JsonToFirestore.h"
#include "FirestoreToJson.h"

namespace FirebaseJsonWrapper {

class FirestoreWrapper {
private:
    AsyncClientClass* _client;
    Firestore::Parent _parent;
    Firestore::Documents _docs;

public:
    FirestoreWrapper(AsyncClientClass& client, const String& projectId, const String& databaseId = "(default)") 
        : _client(&client), _parent(projectId, databaseId) {}

    // Bind this service to the FirebaseApp for Auth Token management
    void bind(FirebaseApp& app) {
        app.getApp<Firestore::Documents>(_docs);
    }

    void setProjectId(const String& projectId) {
        _parent = Firestore::Parent(projectId, _parent.getDatabaseId());
    }

    String createDocument(const String& path, JsonVariant json, const String& documentId = "") {
        Document<Values::Value> doc = JsonToFirestore::createDocument(json);
        if (documentId.length() > 0) {
            String collectionId = path; // Assuming path is collection ID if doc ID is provided separately
            return _docs.createDocument(*_client, _parent, collectionId, documentId, DocumentMask(), doc);
        } else {
            // Path is treated as collection path, server generates ID
            // Firestore::Documents::createDocument overload for auto-id uses collection path
            return _docs.createDocument(*_client, _parent, path, DocumentMask(), doc);
        }
    }

    void createDocument(const String& path, JsonVariant json, AsyncResultCallback cb, const String& uid = "") {
        Document<Values::Value> doc = JsonToFirestore::createDocument(json);
        _docs.createDocument(*_client, _parent, path, DocumentMask(), doc, cb, uid);
    }

    String patchDocument(const String& path, JsonVariant json) {
        // Generate mask from JSON keys
        String maskStr = JsonToFirestore::createMask(json);
        DocumentMask mask(maskStr);
        DocumentMask updateMask(maskStr);
        
        Document<Values::Value> doc = JsonToFirestore::createDocument(json);
        PatchDocumentOptions options(updateMask, mask, Precondition());
        return _docs.patchDocument(*_client, _parent, path, options, doc);
    }

    void patchDocument(const String& path, JsonVariant json, AsyncResultCallback cb, const String& uid = "") {
        String maskStr = JsonToFirestore::createMask(json);
        DocumentMask mask(maskStr);
        DocumentMask updateMask(maskStr);

        Document<Values::Value> doc = JsonToFirestore::createDocument(json);
        PatchDocumentOptions options(updateMask, mask, Precondition());
        _docs.patchDocument(*_client, _parent, path, options, doc, cb, uid);
    }
    
    // Read operations with automatic parsing
    
    bool getDocument(const String& path, JsonDocument& doc, const String& mask = "") {
        GetDocumentOptions options;
        if (mask.length() > 0) options = GetDocumentOptions(DocumentMask(mask));
        
        String payload = _docs.get(*_client, _parent, path, options);
        // Using getLastError() if available, but AsyncClient might not expose it directly in public API easily
        // Usually we check payload or aClient->lastError().code()
        // Assuming we can access client error
        // Re-check FirebaseClient: _lastError() is internal/private?
        // AsyncClientClass usually inherits from something or has error access.
        // It has error() method returning FirebaseError.
        
        if (payload.length() > 0 && payload.indexOf("\"error\":") == -1) {
             // Basic check, robust check relies on status code which we might not have in sync call easily
             FirestoreToJson::parseResponse(payload, doc);
             return true;
        }
        return false;
    }

    // Async get
    // User provides callback. Inside callback, user calls FirestoreToJson::parseResponse(aResult.payload(), doc);
    void getDocument(const String& path, AsyncResultCallback cb, const String& mask = "", const String& uid = "") {
        GetDocumentOptions options;
        if (mask.length() > 0) options = GetDocumentOptions(DocumentMask(mask));
        _docs.get(*_client, _parent, path, options, cb, uid);
    }
};

}

#endif
