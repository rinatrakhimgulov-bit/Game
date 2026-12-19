Shader "Iskazhenie/ColossusSurface" {
    Properties {
        _ColossusAlbedo ("Color", 2D) = "white" {}
        _ColossusNormal ("Normal", 2D) = "bump" {}
        _NormalStrength ("Normal strength", Range(0,1)) = 0
    }
    SubShader {
        Tags { "Queue"="Geometry" "RenderType"="Opaque" }
        Cull Off ZWrite On
        Pass {
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "UnityCG.cginc"
            sampler2D _ColossusAlbedo,_ColossusNormal;
            half _NormalStrength;
            struct V {float4 p:POSITION;float3 n:NORMAL;float4 t:TANGENT;float2 uv:TEXCOORD0;};
            struct O {float4 p:SV_POSITION;float2 uv:TEXCOORD0;half3 n:TEXCOORD1;half3 t:TEXCOORD2;half s:TEXCOORD3;};
            O vert(V v){
                O o;o.p=UnityObjectToClipPos(v.p);o.uv=v.uv;o.n=UnityObjectToWorldNormal(v.n);
                o.t=UnityObjectToWorldDir(v.t.xyz);o.s=v.t.w*unity_WorldTransformParams.w;return o;
            }
            fixed4 frag(O i):SV_Target{
                half3 n=normalize(i.n);
                if(_NormalStrength>.01h&&dot(i.t,i.t)>.05h){
                    half3 t=normalize(i.t);
                    half3 b=cross(n,t)*i.s;
                    half3 m=UnpackNormal(tex2D(_ColossusNormal,i.uv));
                    n=normalize(lerp(n,m.x*t+m.y*b+m.z*n,_NormalStrength));
                }
                half key=saturate(dot(n,normalize(half3(-.25,.78,-.48))));
                half fill=saturate(dot(n,normalize(half3(.60,.37,.45))));
                return fixed4(tex2D(_ColossusAlbedo,i.uv).rgb*(.62h+.49h*key+.15h*fill),1);
            }
            ENDCG
        }
        UsePass "Legacy Shaders/VertexLit/SHADOWCASTER"
    }
    Fallback Off
}
