Shader "Iskazhenie/MedicVisibleColor" {
    Properties {
        _MedicAlbedo ("Medic color", 2D) = "white" {}
    }
    SubShader {
        Tags { "Queue"="Geometry" "RenderType"="Opaque" }
        Cull Off
        ZWrite On
        Pass {
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "UnityCG.cginc"
            sampler2D _MedicAlbedo;
            struct Input { float4 vertex : POSITION; float3 normal : NORMAL; float2 uv : TEXCOORD0; };
            struct Output { float4 position : SV_POSITION; float2 uv : TEXCOORD0; float3 n : TEXCOORD1; };
            Output vert(Input v) {
                Output o;
                o.position=UnityObjectToClipPos(v.vertex);
                o.n=UnityObjectToWorldNormal(v.normal);
                o.uv=v.uv;
                return o;
            }
            fixed4 frag(Output i) : SV_Target {
                half3 n=normalize(i.n);
                half3 a=tex2D(_MedicAlbedo,i.uv).rgb;
                half key=saturate(dot(n,normalize(half3(-.25,.78,-.48))));
                half fill=saturate(dot(n,normalize(half3(.60,.37,.45))));
                return fixed4(a*(.67h+.41h*key+.15h*fill),1);
            }
            ENDCG
        }
        // Keep the original shadow caster under the built-in renderer.
        UsePass "Legacy Shaders/VertexLit/SHADOWCASTER"
    }
    Fallback Off
}
