#ifndef FIREBASE_JSON_FIRESTORE_H
#define FIREBASE_JSON_FIRESTORE_H

#include <ArduinoJson.h>
#include <FirebaseClient.h>
#include "JsonToFirestore.h"
#include "FirestoreToJson.h"

namespace FirebaseJsonWrapper {

using namespace firebase_ns;

class FirestoreWrapper {
private:
    AsyncClientClass* _client;
    Firestore::Parent _parent;
    Firestore::Documents _docs;

public:
    FirestoreWrapper(AsyncClientClass& client, const String& projectId, const String& databaseId = "(default)") 
        : _client(&client), _parent(projectId, databaseId) {}

    void bind(FirebaseApp& app) {
        app.getApp<Firestore::Documents>(_docs);
    }

    void setProjectId(const String& projectId) {
        _parent = Firestore::Parent(projectId, _parent.getDatabaseId());
    }

    String createDocument(const String& path, JsonVariant json, const String& documentId = "") {
        Document<Values::Value> doc = JsonToFirestore::createDocument(json);
        if (documentId.length() > 0) {
            String collectionId = path;
            return _docs.createDocument(*_client, _parent, collectionId, documentId, DocumentMask(), doc);
        } else {
            return _docs.createDocument(*_client, _parent, path, DocumentMask(), doc);
        }
    }

    void createDocument(const String& path, JsonVariant json, AsyncResultCallback cb, const String& uid = "") {
        Document<Values::Value> doc = JsonToFirestore::createDocument(json);
        _docs.createDocument(*_client, _parent, path, DocumentMask(), doc, cb, uid);
    }

    String patchDocument(const String& path, JsonVariant json) {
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
    
    bool getDocument(const String& path, JsonDocument& doc, const String& mask = "") {
        GetDocumentOptions options;
        if (mask.length() > 0) options = GetDocumentOptions(DocumentMask(mask));
        
        String payload = _docs.get(*_client, _parent, path, options);
        
        if (payload.length() > 0 && payload.indexOf("\"error\":") == -1) {
             FirestoreToJson::parseResponse(payload, doc);
             return true;
        }
        return false;
    }

    void getDocument(const String& path, AsyncResultCallback cb, const String& mask = "", const String& uid = "") {
        GetDocumentOptions options;
        if (mask.length() > 0) options = GetDocumentOptions(DocumentMask(mask));
        _docs.get(*_client, _parent, path, options, cb, uid);
    }
};

}

#endif
