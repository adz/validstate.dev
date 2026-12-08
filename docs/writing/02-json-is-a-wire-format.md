---
title: "JSON is a wire format, not a testing DSL"
slug: json-is-a-wire-format
date: 2026-12-08
tags: [fsharp, testing, reified]
summary: Building API payloads, deriving bad inputs and checking responses with Reified.Data.
---

# JSON is a wire format, not a testing DSL

My API needs JSON on the wire. In a test, I might want to start with a valid request, leave out a field or give it a value of the wrong type. I want to make those changes in F# and render the JSON when I'm ready to send the request.

[Reified.Data](https://adz.github.io/Reified/data/index.html) gives me `Data`, an F# type for structured values whose shape can vary. Reified uses it as input to its schemas: I can map values from JSON, config files or command-line arguments into `Data` and check them against the same schema. In these tests I build the `Data` values directly.

I'll use a device registration endpoint to show why I keep those steps separate. If I interpolate an ID containing quotes into the JSON, the parser can reject the request before the server validates the ID. My test can get the `400 Bad Request` it expected without testing the ID at all.

## A small payload

I'll start with an ID and an enabled flag. For a fixed request this small, I'd probably write the JSON.

```json
{
    "deviceId": "MAC-001",
    "enabled": true
}
```

Here's the same fixture using Reified.Data. The examples in this post use [Reified.Data 0.14.0](https://www.nuget.org/packages/Reified.Data/0.14.0).

```fsharp prepare
open Reified
open Reified.DataDSL
open System.Text.Json
```

```fsharp run
let payload =
    data [
        "deviceId" => "MAC-001"
        "enabled" => true
    ]
```

```fsharp transcript
> printfn "%s" (Data.Json.renderIndented payload);;
{
  "deviceId": "MAC-001",
  "enabled": true
}
```

Each `=>` builds a field, and `data` turns the list of fields into an object. `Data.Json.renderIndented` gives me JSON I can read in the test output. For a fixed payload this small, there isn't much in it.

## Let the test supply the values

Now I want the test to supply the ID. It's tempting to interpolate it straight into the request.

```fsharp run
let interpolatedPayload id =
    $$"""{"deviceId":"{{id}}","enabled":true}"""

let quotedId = "MAC-\"001\""

try
    use document = JsonDocument.Parse(interpolatedPayload quotedId)
    failwith "Expected invalid JSON."
with :? JsonException ->
    printfn "The server's JSON parser would reject this request."
```

The interpolated field comes out as `"deviceId":"MAC-"001""`. Here's the same ID passed as an F# string to the fixture builder:

```fsharp run
let parameterisedPayload (id: string) =
    data [
        "deviceId" => id
        "enabled" => true
    ]

let body = parameterisedPayload quotedId |> Data.Json.renderIndented

let readId (json: string) =
    use document = JsonDocument.Parse(json)
    document.RootElement.GetProperty("deviceId").GetString()

if readId body <> quotedId then
    failwith "The device ID didn't round-trip."
```

```fsharp transcript
> printfn "%s" body;;
{
  "deviceId": "MAC-\"001\"",
  "enabled": true
}
```

The ID is an ordinary F# string. The renderer escapes it when I turn the payload into JSON. While an anonymous record and a serializer would work well here too, I start getting more out of Reified.Data when I want to change the shape of the request between tests.

## Add a configuration and a list of protocols

Let's give the device a polling interval and a list of protocols.

```fsharp run
let baseline =
    data [
        "deviceId" => "MAC-001"
        "config" => [
            "enabled" => true
            "pollInterval" => 100
        ]
        "protocols" => [ "modbus" ]
    ]
```

```fsharp transcript
> printfn "%s" (Data.Json.renderIndented baseline);;
{
  "deviceId": "MAC-001",
  "config": {
    "enabled": true,
    "pollInterval": 100
  },
  "protocols": [
    "modbus"
  ]
}
```

The list of fields under `config` becomes another object. The list of strings under `protocols` becomes an array. From here on, I'll use this request as the baseline.

## Let's send it something wrong

Say the polling interval is required and has to be positive. I'll start with a valid registration and replace just that field.

```fsharp run
let negativeInterval =
    baseline
    |> Data.patch [ replace "config.pollInterval" -1 ]
```

```fsharp transcript
> printfn "%s" (Data.Json.renderIndented negativeInterval);;
{
  "deviceId": "MAC-001",
  "config": {
    "enabled": true,
    "pollInterval": -1
  },
  "protocols": [
    "modbus"
  ]
}
```

`Data.patch` gives me a new request, so I can still use `baseline` for the successful case. I also want to know what happens when the interval is missing, when somebody sends it as a string and when they send `null`. Once I've got a few of these, I can name them and build them together.

```fsharp run
let requests =
    baseline
    |> variants [
        variant "valid" []
        variant "missing interval" [ remove "config.pollInterval" ]
        variant "negative interval" [ replace "config.pollInterval" -1 ]
        variant "string interval" [ replace "config.pollInterval" "100" ]
        variant "null interval" [ replace "config.pollInterval" nil ]
    ]
```

```fsharp transcript
> requests
- |> List.map (fun req -> $"{req.Name}: {Data.Json.render req.Value}")
- |> List.iter (printfn "%s");;
valid: {"deviceId":"MAC-001","config":{"enabled":true,"pollInterval":100},"protocols":["modbus"]}
missing interval: {"deviceId":"MAC-001","config":{"enabled":true},"protocols":["modbus"]}
negative interval: {"deviceId":"MAC-001","config":{"enabled":true,"pollInterval":-1},"protocols":["modbus"]}
string interval: {"deviceId":"MAC-001","config":{"enabled":true,"pollInterval":"100"},"protocols":["modbus"]}
null interval: {"deviceId":"MAC-001","config":{"enabled":true,"pollInterval":null},"protocols":["modbus"]}
```

Each case starts from the same request. If the endpoint gains another required field, I can add it to the baseline once. And when I'm reading the test later, I can see what made the input invalid from the line that creates it.

There's a small detail here I care about. If I rename `pollInterval` in the baseline and forget to update the `replace` paths, the fixture should fail to build. Otherwise I could end up testing a perfectly valid request under the name “negative interval”. In 0.14.0, `Data.patch` and `variants` raise on an invalid edit. For a single patch I can use `Data.tryPatch` and get a `Result`. I'm working on making these failures explicit across the DSL, with test helpers for the places where I do want a failure to stop the test.

Sometimes the point of the test really is to send broken JSON. I still use a string for that. Here I want the JSON parser to succeed so the request reaches the code I'm trying to test.

## Change two things at once

Patches are handy for valid requests too. I want another test for a device that polls more often and supports serial as well as Modbus.

```fsharp run
let fastDevice =
    baseline
    |> Data.patch [
        replace "config.pollInterval" 10
        append "protocols" "serial"
    ]
```

```fsharp transcript
> printfn "%s" (Data.Json.renderIndented fastDevice);;
{
  "deviceId": "MAC-001",
  "config": {
    "enabled": true,
    "pollInterval": 10
  },
  "protocols": [
    "modbus",
    "serial"
  ]
}
```

The dotted path takes me straight to the interval. `append` keeps Modbus in the list and adds serial. I can see both changes without reading through another copy of the fixture.

## What do I actually care about in the response?

Suppose the server returns the effective configuration for that faster device. I want to check that it applied the new interval, enabled serial and left out the error field.

With `System.Text.Json`, I can walk down to each value and check it.

```fsharp run
let response =
    """{"deviceId":"MAC-001","config":{"pollInterval":10,"enabled":true},"protocols":["modbus","serial"],"registeredAt":"2026-12-08"}"""

let checkJsonResponse (body: string) =
    use document = JsonDocument.Parse(body)
    let root = document.RootElement
    let interval = root.GetProperty("config").GetProperty("pollInterval")
    let protocols = root.GetProperty("protocols").EnumerateArray()

    if interval.GetInt32() <> 10 then
        failwith "Expected a polling interval of 10."

    if protocols |> Seq.exists (fun item -> item.GetString() = "serial") |> not then
        failwith "Expected serial in the protocol list."

    if root.TryGetProperty("error") |> fst then
        failwith "Expected the error field to be absent."

checkJsonResponse response
```

With Reified.Data I still parse the JSON, then I describe the parts of the response I care about.

```fsharp run
let checkRegistration responseData =
    responseData
    |> Data.tryMatch [
        at "config" (containing [ "pollInterval" => 10 ])
        at "protocols" (containingItems [ "serial" ])
        absent "error"
    ]

let checkResponse (body: string) =
    use document = JsonDocument.Parse(body)
    document |> Data.ofJsonDocument |> checkRegistration

match checkResponse response with
| Ok () -> printfn "Registration matched."
| Error mismatches -> failwithf "Registration mismatches: %A" mismatches
```

In an HTTP test I'd check the status separately and pass the response body to `checkResponse`. If the interval is wrong and serial is missing, I get both mismatches back. The sample response includes a timestamp, an enabled flag and another protocol. None of those needs to appear in this assertion. If I cared about the *complete* list of protocols, I'd use an exact list expectation.

The part I've come to like most is being able to read a test case and see the one thing it's trying. I can build an ordinary request, change the bit I'm curious about, and say what I expect the server to do with it. I still get JSON on the wire. Most of the test reads like F#.
