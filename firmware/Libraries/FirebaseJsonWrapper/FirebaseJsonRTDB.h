#ifndef FIREBASE_JSON_RTDB_H
#define FIREBASE_JSON_RTDB_H

#include <ArduinoJson.h>
#include <FirebaseClient.h>

namespace FirebaseJsonWrapper {

using namespace firebase_ns;

class RTDBWrapper {
private:
    AsyncClientClass* _client;
    RealtimeDatabase _rtdb;

public:
    RTDBWrapper(AsyncClientClass& client, const String& databaseUrl) 
        : _client(&client), _rtdb(databaseUrl) {}

    void bind(FirebaseApp& app) {
        app.getApp<RealtimeDatabase>(_rtdb);
    }

    void setUrl(const String& url) {
        _rtdb.url(url);
    }

    template<typename T>
    void set(const String& path, T value, AsyncResultCallback cb = NULL, const String& uid = "") {
        _rtdb.set(*_client, path, value, cb, uid);
    }

    void set(const String& path, const JsonVariant& json, AsyncResultCallback cb = NULL, const String& uid = "") {
        String jsonString;
        serializeJson(json, jsonString);
        _rtdb.set(*_client, path, object_t(jsonString), cb, uid);
    }

    void set(const String& path, const JsonDocument& json, AsyncResultCallback cb = NULL, const String& uid = "") {
        String jsonString;
        serializeJson(json, jsonString);
        _rtdb.set(*_client, path, object_t(jsonString), cb, uid);
    }

    template<typename T>
    void push(const String& path, T value, AsyncResultCallback cb = NULL, const String& uid = "") {
        _rtdb.push(*_client, path, value, cb, uid);
    }

    void push(const String& path, const JsonVariant& json, AsyncResultCallback cb = NULL, const String& uid = "") {
        String jsonString;
        serializeJson(json, jsonString);
        _rtdb.push(*_client, path, object_t(jsonString), cb, uid);
    }

    void push(const String& path, const JsonDocument& json, AsyncResultCallback cb = NULL, const String& uid = "") {
        String jsonString;
        serializeJson(json, jsonString);
        _rtdb.push(*_client, path, object_t(jsonString), cb, uid);
    }

    template<typename T>
    void update(const String& path, T value, AsyncResultCallback cb = NULL, const String& uid = "") {
        _rtdb.update(*_client, path, value, cb, uid);
    }

    void update(const String& path, const JsonVariant& json, AsyncResultCallback cb = NULL, const String& uid = "") {
        String jsonString;
        serializeJson(json, jsonString);
        _rtdb.update(*_client, path, object_t(jsonString), cb, uid);
    }

    void update(const String& path, const JsonDocument& json, AsyncResultCallback cb = NULL, const String& uid = "") {
        String jsonString;
        serializeJson(json, jsonString);
        _rtdb.update(*_client, path, object_t(jsonString), cb, uid);
    }

    void get(const String& path, AsyncResultCallback cb, const String& uid = "") {
        _rtdb.get(*_client, path, cb, false, uid);
    }

    static bool toDoc(AsyncResult& result, JsonDocument& doc) {
        if (result.payload().length() > 0) {
            DeserializationError error = deserializeJson(doc, result.payload());
            return !error;
        }
        return false;
    }
};

}

#endif
