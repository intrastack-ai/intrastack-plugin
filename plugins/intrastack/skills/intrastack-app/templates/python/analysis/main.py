from intrastack import Response, mcp_tool


@mcp_tool(name="hello", description="Say hello", input_schema={"type": "object"})
async def hello(args, ctx):
    return {"message": "Hello from Python", "user": ctx.user.email}


async def fetch(request, ctx):
    return Response.json({"user": ctx.user.email, "ok": True})
