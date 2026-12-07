---
title: Concurrency is easy until something goes wrong
date: 2026-12-07
slug: concurrency-is-easy-until-something-goes-wrong
tags: [fsharp, concurrency, axial]
summary: What happens to resources and concurrent work when an operation fails or gets cancelled?
---

# Concurrency is easy until something goes wrong

I've spent a fair bit of this year working on [Axial](https://github.com/adz/Axial), a library for writing concurrent and effectful F# code.

A lot of my motivation for building it comes from working on industrial control systems, but also from years of building web and desktop applications. There are some remarkably similar problems across all three.

Recently I've been playing with something I've called PixelRipper. I originally wanted to visualise different approaches to concurrent programming in .NET and see how they behaved under different workloads.

Some of the results surprised me.

I expected creating threads directly to perform considerably worse than using the thread pool. In some of my experiments, it really didn't. Certainly not to the extent I'd expected.

It got me thinking about what I actually want from a concurrency library.

Performance matters, of course. But I think the much more interesting problems start when we introduce failure, cancellation, shared resources and dependencies between concurrent operations.

So rather than trying to demonstrate everything Axial can do, I thought I'd pick a couple of those problems and play with them a bit.

The visualisations below replay events from the experiments in this post. I ran them with .NET 10 and Axial 0.17.0.

## Let's leak some resources

Let's start with something fairly simple. We've got a pool of 24 connections and we're going to repeatedly acquire some of them, do some work, and release them.

Occasionally, something will fail.

```fsharp no-check reason="Excerpt with setup supplied by the surrounding example"
let process () =
    task {
        let! connection = acquire ()
        do! work connection
        release connection
    }
```

I'm sure most people reading this have already spotted the problem. If `work` throws, we never release the connection. Do that often enough and the pool runs out.

Of course, this isn't a particularly interesting bug. I'd expect most developers to spot it, and I'd expect an LLM to fix it fairly reliably.

So let's fix it.

```fsharp no-check reason="Excerpt with setup supplied by the surrounding example"
let process () =
    task {
        let! connection = acquire ()

        try
            do! work connection
        finally
            release connection
    }
```

Much better. We've established who owns the connection and what should happen to it when we leave that function.

But what if we need more than one connection?

## We've got a finally. What could possibly go wrong?

This time we're acquiring three connections concurrently before doing something with them.

```fsharp no-check reason="Excerpt with setup supplied by the surrounding example"
let process () =
    task {
        let! connections =
            [| acquire (); acquire (); acquire () |]
            |> Task.WhenAll

        try
            do! work connections
        finally
            connections |> Array.iter release
    }
```

We've got a `try/finally`. We're waiting for all our tasks. We're releasing all our connections when we're finished.

It looks fairly reasonable.

But what happens if the third connection fails to open?

`Task.WhenAll` waits for all three acquisitions and then throws when we await it. We never actually get to the `try/finally`.

Two connections were successfully acquired, but our code never received the array of connections to release.

The individual operations can all look perfectly reasonable in isolation. Put them together and we leak connections.

And adding more `finally` blocks isn't necessarily going to help. We need to think about where ownership begins and ends, and how it's transferred between functions.

## Establishing ownership

What if we just move the acquisition inside the `try`? The `finally` will run now, but it still needs to know which connections to release. If `Task.WhenAll` throws, we still never get the array.

One way we could fix this is to keep track of every connection as soon as it's acquired.

If any acquisition fails, we still have a record of everything that needs to be released. We need to make that tracking safe under concurrent access, and ensure that all the acquisition tasks have settled before cleaning up.

Something like this:

```fsharp no-check reason="Excerpt with setup supplied by the surrounding example"
let process () =
    task {
        let acquired = ConcurrentBag<Connection>()

        let acquireTracked () =
            task {
                let! connection = acquire ()
                acquired.Add connection
                return connection
            }

        try
            let! connections =
                [|
                    acquireTracked ()
                    acquireTracked ()
                    acquireTracked ()
                |]
                |> Task.WhenAll

            do! work connections
        finally
            for connection in acquired do
                release connection
    }
```

That's perfectly doable. Assuming our release operation doesn't throw, this addresses the problem we've introduced.

I don't want to write that tracking code every time I need to acquire a few resources concurrently.

In Axial, we can describe the acquisition and release of a resource together.

```fsharp no-check reason="Excerpt with setup supplied by the surrounding example"
let acquireScopedConn =
    Flow.scopeAcquireRelease
        acquireConn
        releaseConn
```

`acquireScopedConn` is a flow. Each time it runs, it acquires a connection, registers its release with the scope and returns the connection.

`Flow.sequencePar` takes a list of flows and gives us one flow that runs them concurrently. If all three acquisitions succeed, it gives us the connections in the same order as the input list. That's the list we pass to `work`.

```fsharp no-check reason="Excerpt with setup supplied by the surrounding example"
let process =
    flow {
        let! connections =
            [ acquireScopedConn; acquireScopedConn; acquireScopedConn ]
            |> Flow.sequencePar

        return! work connections
    }
    |> Flow.scoped
```

The scope owns the successfully acquired resources, even if the parallel operation as a whole fails.

When the parallel acquisition succeeds, the resources move to the enclosing scope, which is why `work` can still use them. If the acquisition fails part-way through, the parallel operation closes the branch scopes and releases what they acquired.

We can acquire resources sequentially or concurrently. We can move that acquisition into other functions without having to move all the cleanup logic with it.

Let's compare all four approaches.

Each panel below is a separate pool. The version with the late `finally` has two connections left after 16 batches. Both the tracked version and the Axial version get all 24 back after every batch.

<iframe class="axial-chaos-embed" src="/assets/axial-chaos-replay.html#connections" title="Connection pool replay" width="760" height="460" loading="lazy"></iframe>

The important comparison isn't really between the first implementation and Axial. It's between the last two.

Both are intended to do the right thing. But in one of them, the application is responsible for coordinating resource ownership. In the other, that coordination is part of the abstraction we're using.

I'd much rather have to get that abstraction right once.

## What about the work itself?

So far we've been looking at the lifetime of resources. But what about the lifetime of the concurrent operations using those resources?

Imagine we have an operation that starts three other operations concurrently. Each of those starts some more concurrent work of its own.

Some of that work needs resources. It might be a database connection, a network session, a file handle or something else that needs to be released when we're finished with it.

Now let's make one of those operations fail.

What should happen?

Should its siblings continue running? What about their children? Should the parent return immediately? Who releases the resources? What if we cancel the whole operation while that's happening?

These aren't really questions about how to run things concurrently. They're questions about how to coordinate concurrent work.

## A little concurrency chaos machine

I've put together a small experiment to explore this.

The experiment starts a tree of concurrent operations. Each leaf acquires a resource, does some work and eventually releases it.

We can watch the operations run, see which resources are currently acquired, and introduce failure or cancellation.

The things I'm interested in aren't how many operations we can run per second or how quickly we can start them.

I'm interested in what happens when we stop.

In particular, when the top-level operation returns:

- Is anything still running?
- Are any resources still acquired?
- Can anything belonging to that operation still modify state?

These seem like fairly reasonable things to want to know.

Choose a successful run, a nested failure or an external cancellation in the replay below. You can scrub through it to see which leaves still hold resources. Each leaf takes 180 ms to release its resource. All three versions record a leaf as finished after its release has finished, so the dots in the trees mean the same thing.

<iframe class="axial-chaos-embed" src="/assets/axial-chaos-replay.html#execution" title="Nested execution replay" width="760" height="460" loading="lazy"></iframe>

## Waiting for everything isn't quite enough

If one task fails, `Task.WhenAll` still waits for the others to finish. That might be exactly what we want. But in this example, one failure means we can't use the result, so why let the other tasks keep working?

In the coordinated Task version, all the leaves share a cancellation token linked to the caller's. When one fails, it asks the others to stop straight away.

```fsharp no-check reason="Excerpt with setup supplied by the surrounding example"
let leaf id () : Task =
    task {
        use _ = resource id
        do! Task.Delay(duration failAt id, cts.Token)

        if Some id = failAt then
            cts.Cancel()
            failwith $"Injected failure at {id}"
    }
```

Each task still releases its resource when it stops. We keep using `Task.WhenAll` at each level so the root waits for all that cleanup before it returns.

So the Task version does two things. It tells the other tasks to stop, then waits for them to finish. How does that look in Axial?

## Structured concurrency

One of the things I've been working on in Axial is structured concurrency.

Concurrent work has a lifetime associated with the scope in which it was started.

When that scope finishes, the work it owns cannot simply be left running in the background.

In Axial, `Flow.sequencePar` does both jobs. When it receives a child's failure, it asks the other branches to stop, then waits for them and their cleanup. I use the word *interrupt* for that request to stop. It's like signalling cancellation with `cts.Cancel()`. The wait is the other part, the one we used `Task.WhenAll` for.

There's a difference in when the request goes out. The Task example calls `cts.Cancel()` as soon as the leaf hits the failure. If the Axial child has its own scope, that scope finishes cleaning up before `sequencePar` sees the failure and interrupts the siblings.

Signalling cancellation isn't the same thing as having stopped. An operation might still be finishing some work or releasing a resource.

I don't just want to know that I've asked everything to stop. I want to know that it has stopped.

In Axial, our tree of concurrent operations is essentially this:

```fsharp no-check reason="Excerpt with setup supplied by the surrounding example"
let branch id =
    children id
    |> List.map leaf
    |> Flow.sequencePar

let root =
    branches
    |> List.map branch
    |> Flow.sequencePar
```

The individual operations don't need to know how many siblings they have, who owns the cancellation token or what other operations need to be stopped when they fail.

The coordination is a property of how we've composed them.

And if those individual operations are acquiring scoped resources, we've also got a way of composing resource ownership with the lifetime of our concurrent work.

## Let's break it a lot

Some things should always be true, however the work gets scheduled. If we acquire a resource, we should release it exactly once. When the root returns, all the work it started should have finished. That should hold on a successful run, when a task fails and when we cancel the whole thing.

<aside class="post-callout" aria-label="Property-based testing">
  <div class="post-callout-title">Property-based testing</div>
  <p>Generate different workloads and check the same properties each time. The events can happen in different orders and the checks should still hold.</p>
</aside>

We're going to run the same experiment repeatedly, but vary a few things each time.

- How long it takes to acquire resources.
- How long each operation runs for.
- Which operation fails.
- When we cancel the root operation.
- How long it takes to release resources.

I varied the release time because I wanted to see whether an interrupted operation would wait for cleanup, even when it took a while.

Each execution has a seed so we can reproduce the generated workload, although we can't necessarily reproduce the exact scheduling of concurrent operations.

Start with **Manual**, seed **1002**, in the wall below. Open the **Recorded event timeline** tab. Every release comes before `returned`. Now switch to **Early return**. It runs the same plan and reports success, but three releases happen after `returned`. There was no failure or cancellation in that plan.

In the **Checks** tab, hover over a check or tab to it to see what it tests.

That matters if the caller starts another batch as soon as the first one returns. It might expect to have all its connections back, while the old batch still has some of them. The outcome alone doesn't tell us that. The event log does.

<iframe class="axial-chaos-embed" src="/assets/axial-chaos-replay.html#stress" title="Seeded runs and invariant checks" width="760" height="460" loading="lazy"></iframe>

I look for work for 150 ms after the root returns, whichever implementation I'm running. The propagation checks allow 5 ms for timer resolution and for writes already racing with the stop signal. Both are limits of what this experiment can tell us.

## Testing the abstraction instead of the application

I've been testing Axial itself the same way. I generate trees that combine parallel execution, races, timeouts and interruption, then check what still holds.

I've also been running torture tests against [queues](https://github.com/adz/Axial/blob/85a79ad9a4a911b8a05915a5afc58fefa87eed5b/examples/Axial.TortureTest/Queues.fs#L58-L70), [hubs](https://github.com/adz/Axial/blob/85a79ad9a4a911b8a05915a5afc58fefa87eed5b/examples/Axial.TortureTest/Hubs.fs#L117-L142), [caches](https://github.com/adz/Axial/blob/85a79ad9a4a911b8a05915a5afc58fefa87eed5b/examples/Axial.TortureTest/Caches.fs#L37-L65), [scopes](https://github.com/adz/Axial/blob/85a79ad9a4a911b8a05915a5afc58fefa87eed5b/examples/Axial.TortureTest/Scopes.fs#L31-L78) and [fibres](https://github.com/adz/Axial/blob/85a79ad9a4a911b8a05915a5afc58fefa87eed5b/examples/Axial.TortureTest/Fibers.fs#L47-L72), introducing failures and interruptions while they're being used concurrently.

One of these tests found that interrupting a queue reader during a handoff could let another reader take a later item first. [The fix makes the next reader wait until that handoff has finished.](https://github.com/adz/Axial/commit/ad6f92b3493c67a3529ecba0a9fd0e22aede1884)

That's one of the reasons I think this approach is worthwhile. I'm not particularly interested in claiming that I've built a concurrency library that can't have bugs. I haven't.

I'm interested in concentrating these sorts of problems somewhere we can systematically investigate them.

If we discover a bug in the way parallel operations are interrupted, we can fix it in the implementation of parallel operations.

We don't have to independently discover and fix that same class of bug in every application using them.

And once we've established some confidence in those abstractions, we can use them to build considerably more complicated things.

Of course, passing a few hundred randomised tests doesn't prove correctness. There are still possible execution sequences we haven't explored, and there are limitations to what our instrumentation can observe.

But I think it's a considerably better starting point than hoping we've considered every possible interaction ourselves.

## Why I think this matters more now

I've been thinking about this quite a bit in the context of using LLMs to write software.

LLMs are remarkably good at generating code that works. I'm less comfortable relying on them to consider all the different ways in which a piece of concurrent code might not work.

To be fair, I'm not particularly comfortable relying on myself to do that either.

As we introduce concurrency, the number of possible execution paths grows very quickly. Then we introduce failure and cancellation, and things get considerably more complicated.

What I find interesting about structured concurrency is that we're not necessarily getting better at reasoning about all those possibilities.

We're removing some of them.

If a parallel operation guarantees that its owned children have settled before it returns, we don't have to reason about what those children might be doing after it returns.

If a resource is owned by a scope, we don't have to independently establish ownership every time we compose the operation that acquires it with something else.

It's one of the reasons I like using types to represent domain invariants.

If we've constructed a type that cannot represent an invalid state, we don't need to continually reason about what happens when that invalid state occurs.

We're reducing the number of things we need to think about.

I think this is a much more interesting direction than just trying to get LLMs to generate better code.

We can change the code they're being asked to generate.

## A slightly different way of thinking about libraries

I've spent a lot of time thinking about what makes a library useful.

I used to think about it primarily in terms of what functionality it provided and how much code it saved me from writing.

Increasingly, I find myself thinking about what guarantees it provides and how those guarantees compose.

It's not just that `Flow.sequencePar` saves me from writing some cancellation code.

It's that I can use it inside another concurrent operation, which itself acquires resources, which might be interrupted by something else, and still have a useful set of properties I can reason about.

There are still plenty of things we need to get right.

We still need to understand our domain. We need to decide how failures should be handled. We need to ensure our operations cooperate with interruption. We need to be careful about side effects that can't be undone.

Structured concurrency isn't going to solve those problems for us.

But there are whole classes of problems that I'd much rather solve in a library than repeatedly solve in application code.

Especially if a growing proportion of that application code is going to be generated by LLMs.

I'd rather give them a smaller problem to solve.

That's a large part of why I'm building Axial.

And it's something I'd like to explore a lot more.

---


[Axial on GitHub](https://github.com/adz/Axial) · [Axial documentation](https://adz.github.io/Axial/)
